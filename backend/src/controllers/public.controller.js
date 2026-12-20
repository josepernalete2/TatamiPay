import prisma from '../lib/prisma.js';
import {
  TIMEOUT_VERIFICACION_MINUTOS,
  parsearMontoUniversal,
  parsearNotificacionBancariaUniversal,
  verificarReportePagoAlumno,
} from '../services/conciliacion.service.js';
import {
  calcularConversionConTasas,
  obtenerTasasPorPais,
} from '../services/tasas.service.js';
import { subirComprobante } from '../services/storage.service.js';

/**
 * GET /api/public/:slugDojo/info
 * Devuelve los datos públicos de pago del Dojo adaptados a su país y moneda,
 * incluyendo las tasas automáticas vigentes (`montoLocalCalculado` y `tasaAplicada`).
 */
export async function obtenerInfoPublicaDojo(req, res) {
  const { dojo } = req;
  const pais = dojo.pais === 'AR' ? 'AR' : 'VE';

  let tasasPais = [];
  try {
    const resTasas = await obtenerTasasPorPais(pais);
    tasasPais = resTasas.tasas || [];
  } catch {
    tasasPais = [];
  }

  const tasaUsdAuto = tasasPais.find((t) => t.codigo === 'USD_BCV')?.valor ?? null;
  const tasaEurAuto = tasasPais.find((t) => t.codigo === 'EUR_BCV')?.valor ?? null;
  const conversionBase = calcularConversionConTasas(Number(dojo.cuotaMensualBase), dojo, tasasPais);

  return res.json({
    ok: true,
    dojo: {
      nombre: dojo.nombre,
      slug: dojo.slug,
      pais,
      moneda: dojo.moneda,
      tasaBcv:
        dojo.tasaBcv !== null && dojo.tasaBcv !== undefined ? Number(dojo.tasaBcv) : tasaUsdAuto,
      tasaEuro:
        dojo.tasaEuro !== null && dojo.tasaEuro !== undefined ? Number(dojo.tasaEuro) : tasaEurAuto,
      datosPagoMovil: dojo.datosPagoMovil,
      identificadorFiscalLabel: dojo.identificadorFiscalLabel,
      datosTransferenciaLabel: dojo.datosTransferenciaLabel,
      aliasCbu: dojo.aliasCbu,
      cbuCvu: dojo.cbuCvu,
      bancoPrincipal: dojo.bancoPrincipal,
      telefonoWhatsapp: dojo.telefonoWhatsapp,
      cuotaMensualBase: Number(dojo.cuotaMensualBase),
      montoLocalCalculado: conversionBase.montoLocalCalculado,
      tasaAplicada: conversionBase.tasaAplicada,
      diaVencimientoDefault: dojo.diaVencimientoDefault,
    },
    tasasDisponibles: tasasPais,
  });
}

/**
 * GET /api/public/:slugDojo/buscar-alumno?q=...
 * Permite al alumno buscarse por DNI o nombre y consultar sus cuotas pendientes/vencidas antes de subir el comprobante.
 */
export async function buscarAlumnoPublico(req, res, next) {
  try {
    const { dojo } = req;
    const queryRaw = String(req.query.q || req.query.dni || '').trim();
    const docNormalizado = queryRaw.toUpperCase().replace(/[\s.]/g, '');
    const soloNumeros = queryRaw.replace(/\D/g, '');

    if (soloNumeros.length < 6) {
      return res.status(400).json({
        ok: false,
        error: 'Ingresa tu número completo de Cédula / DNI (al menos 6 dígitos) para consultar tu cuota.',
      });
    }

    const candidatosDocumento = Array.from(
      new Set([
        docNormalizado,
        soloNumeros,
        `V-${soloNumeros}`,
        `E-${soloNumeros}`,
        `J-${soloNumeros}`,
      ])
    );

    const ahora = new Date();
    const mesActual = ahora.getMonth() + 1;
    const anioActual = ahora.getFullYear();

    const [alumnos, resTasas] = await Promise.all([
      prisma.alumno.findMany({
        where: {
          dojoId: dojo.id,
          activo: true,
          OR: candidatosDocumento.map((doc) => ({
            dni: { equals: doc, mode: 'insensitive' },
          })),
        },
        include: {
          cuotas: {
            orderBy: [{ anio: 'desc' }, { mes: 'desc' }],
            take: 6,
          },
        },
        take: 3,
      }),
      obtenerTasasPorPais(dojo.pais === 'AR' ? 'AR' : 'VE').catch(() => ({ tasas: [] })),
    ]);
    const tasasPais = resTasas.tasas || [];

    return res.json({
      ok: true,
      resultados: alumnos.map((al) => {
        const cuotasPendientes = al.cuotas
          .filter((c) => ['PENDIENTE', 'VENCIDA', 'EN_REVISION'].includes(c.estado))
          .sort((a, b) => a.anio - b.anio || a.mes - b.mes);

        const cuotaActual =
          al.cuotas.find((c) => c.mes === mesActual && c.anio === anioActual) ||
          al.cuotas[0] ||
          null;

        const convActual = cuotaActual
          ? calcularConversionConTasas(Number(cuotaActual.montoEsperado), dojo, tasasPais)
          : null;

        return {
          id: al.id,
          nombreCompleto: al.nombreCompleto,
          dniParcial: enmascararDni(al.dni),
          cuotaActual: cuotaActual
            ? {
                id: cuotaActual.id,
                mes: cuotaActual.mes,
                anio: cuotaActual.anio,
                montoEsperado: Number(cuotaActual.montoEsperado),
                montoLocalCalculado: convActual?.montoLocalCalculado ?? null,
                tasaAplicada: convActual?.tasaAplicada ?? null,
                estado: cuotaActual.estado,
                fechaPago: cuotaActual.fechaPago,
              }
            : null,
          cuotasPendientes: cuotasPendientes.map((c) => {
            const conv = calcularConversionConTasas(Number(c.montoEsperado), dojo, tasasPais);
            return {
              id: c.id,
              mes: c.mes,
              anio: c.anio,
              montoEsperado: Number(c.montoEsperado),
              montoLocalCalculado: conv.montoLocalCalculado,
              tasaAplicada: conv.tasaAplicada,
              estado: c.estado,
            };
          }),
        };
      }),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/public/:slugDojo/subir-comprobante
 * Endpoint público para que el alumno se identifique por alumnoId, DNI o nombre,
 * seleccione su cuota pendiente (o se tome la más antigua pendiente), adjunte el comprobante
 * (archivo multipart o JSON con datos extraídos/OCR) y ejecute conciliarPagos() al instante.
 */
export async function subirComprobantePublico(req, res, next) {
  try {
    const { dojo } = req;
    const body = req.body || {};

    // 1. Resolver Alumno por alumnoId, DNI o Nombre
    let alumno = null;

    if (body.alumnoId) {
      alumno = await prisma.alumno.findFirst({
        where: { id: String(body.alumnoId), dojoId: dojo.id },
      });
    } else if (body.dni) {
      const docNorm = String(body.dni).trim().toUpperCase().replace(/[\s.]/g, '');
      const dniDigitos = String(body.dni).replace(/\D/g, '');
      alumno = await prisma.alumno.findFirst({
        where: {
          dojoId: dojo.id,
          OR: [
            { dni: { equals: docNorm, mode: 'insensitive' } },
            ...(dniDigitos.length >= 5 ? [{ dni: { contains: dniDigitos } }] : []),
          ],
        },
      });
    } else if (body.nombre || body.busqueda) {
      const termino = String(body.nombre || body.busqueda).trim();
      const coincidencias = await prisma.alumno.findMany({
        where: {
          dojoId: dojo.id,
          activo: true,
          nombreCompleto: { contains: termino, mode: 'insensitive' },
        },
        take: 5,
      });

      if (coincidencias.length > 1) {
        return res.status(409).json({
          ok: false,
          error:
            'Se encontraron varios alumnos con ese nombre. Por favor ingrese su DNI o seleccione el alumno exacto.',
          candidatos: coincidencias.map((c) => ({
            id: c.id,
            nombreCompleto: c.nombreCompleto,
            dni: c.dni,
          })),
        });
      }
      alumno = coincidencias[0] || null;
    }

    if (!alumno) {
      return res.status(404).json({
        ok: false,
        error: 'No se encontró ningún alumno en este dojo con los datos proporcionados (DNI / nombre).',
      });
    }

    // 2. Resolver la Cuota pendiente a pagar
    let cuota = null;
    if (body.cuotaId) {
      cuota = await prisma.cuota.findFirst({
        where: {
          id: String(body.cuotaId),
          dojoId: dojo.id,
          alumnoId: alumno.id,
        },
      });
    } else if (body.mes && body.anio) {
      cuota = await prisma.cuota.findFirst({
        where: {
          dojoId: dojo.id,
          alumnoId: alumno.id,
          mes: Number.parseInt(body.mes, 10),
          anio: Number.parseInt(body.anio, 10),
        },
      });
    } else {
      // Seleccionar automáticamente la cuota impaga más antigua (priorizando VENCIDA y PENDIENTE)
      cuota = await prisma.cuota.findFirst({
        where: {
          dojoId: dojo.id,
          alumnoId: alumno.id,
          estado: { in: ['VENCIDA', 'PENDIENTE', 'EN_REVISION'] },
        },
        orderBy: [{ anio: 'asc' }, { mes: 'asc' }],
      });
    }

    if (!cuota) {
      return res.status(404).json({
        ok: false,
        error: `El alumno ${alumno.nombreCompleto} no posee cuotas pendientes de pago.`,
      });
    }

    if (cuota.estado === 'PAGADA') {
      return res.status(409).json({
        ok: false,
        error: `La cuota ${String(cuota.mes).padStart(2, '0')}/${cuota.anio} ya figura como PAGADA.`,
      });
    }

    // 3. Extraer metadatos del comprobante (directos o desde texto OCR opcional `textoComprobante`)
    let datosDesdeTexto = null;
    if (body.textoComprobante && String(body.textoComprobante).trim()) {
      datosDesdeTexto = parsearNotificacionBancariaUniversal(String(body.textoComprobante), {
        pais: dojo.pais,
        moneda: dojo.moneda,
      });
    }

    const montoDetectado =
      parsearMontoUniversal(body.montoDetectado ?? body.monto) ??
      datosDesdeTexto?.monto ??
      Number(cuota.montoEsperado);

    const numeroOperacionDetectado =
      (body.numeroOperacionDetectado || body.numeroOperacion || '').toString().trim() ||
      (datosDesdeTexto && !datosDesdeTexto.numeroOperacionAutogenerado
        ? datosDesdeTexto.numeroOperacion
        : null);

    let fechaDetectada = new Date();
    if (body.fechaDetectada) {
      const parsedDate = new Date(body.fechaDetectada);
      if (!Number.isNaN(parsedDate.getTime())) {
        fechaDetectada = parsedDate;
      }
    } else if (datosDesdeTexto?.fechaAcreditacion) {
      fechaDetectada = datosDesdeTexto.fechaAcreditacion;
    }

    const remitenteDetectado =
      (body.remitenteDetectado || body.remitenteNombre || '').toString().trim() ||
      (datosDesdeTexto?.remitenteNombre !== 'Remitente sin identificar'
        ? datosDesdeTexto?.remitenteNombre
        : null) ||
      alumno.nombreCompleto;

    const METODOS_VALIDOS = new Set(['PAGO_MOVIL', 'TRANSFERENCIA', 'ZELLE', 'EFECTIVO']);
    const metodoRaw = String(body.metodoPago || '').trim().toUpperCase().replace(/\s+/g, '_');
    const metodoPago = METODOS_VALIDOS.has(metodoRaw)
      ? metodoRaw
      : dojo.pais === 'VE'
        ? 'PAGO_MOVIL'
        : 'TRANSFERENCIA';

    const bancoOrigen =
      (body.bancoOrigen || datosDesdeTexto?.bancoOrigen || '').toString().trim() || null;
    const telefonoPagador =
      (body.telefonoPagador || body.telefonoOrigen || '').toString().trim() || null;
    const documentoPagador =
      (body.documentoPagador || body.cedulaPagador || '').toString().trim() || null;

    let archivoUrl = body.archivoUrl ? String(body.archivoUrl).trim() : '';
    if (req.file) {
      archivoUrl = await subirComprobante({
        buffer: req.file.buffer,
        mimetype: req.file.mimetype,
        originalname: req.file.originalname,
        slugDojo: dojo.slug,
      });
    }

    const fechaLimiteReporte = new Date(Date.now() + TIMEOUT_VERIFICACION_MINUTOS * 60 * 1000);

    // 4. Registrar ComprobanteAlumno y pasar Cuota a EN_REVISION / EN_VERIFICACION
    const comprobanteCreado = await prisma.$transaction(async (tx) => {
      const nuevoComp = await tx.comprobanteAlumno.create({
        data: {
          dojoId: dojo.id,
          alumnoId: alumno.id,
          cuotaId: cuota.id,
          archivoUrl,
          montoDetectado,
          numeroOperacionDetectado,
          referenciaBancaria: numeroOperacionDetectado,
          fechaDetectada,
          fechaLimiteReporte,
          remitenteDetectado,
          metodoPago,
          bancoOrigen,
          telefonoPagador,
          documentoPagador,
          estadoValidacion: 'PENDIENTE_BANCO',
          estadoVerificacion: 'EN_VERIFICACION',
        },
      });

      await tx.cuota.update({
        where: { id: cuota.id },
        data: {
          estado: 'EN_REVISION',
          estadoVerificacion: 'EN_VERIFICACION',
          referenciaBancaria: numeroOperacionDetectado,
          fechaLimiteReporte,
          motivoRechazo: null,
        },
      });

      return nuevoComp;
    });

    // 5. Ejecutar máquina de estados anti-fraude (duplicados + cruce bancario inmediato)
    const resultadoVerificacion = await verificarReportePagoAlumno(dojo.id, comprobanteCreado.id);
    const resultadoConciliacion = resultadoVerificacion.conciliacion;

    const [comprobanteActualizado, cuotaActualizada] = await Promise.all([
      prisma.comprobanteAlumno.findUnique({ where: { id: comprobanteCreado.id } }),
      prisma.cuota.findUnique({ where: { id: cuota.id } }),
    ]);

    const fueConciliadoAlInstante = comprobanteActualizado.estadoVerificacion === 'VERIFICADO';
    const fueDuplicado = comprobanteActualizado.estadoVerificacion === 'ALERTA_DUPLICADO';
    const fueMontoDiferente =
      comprobanteActualizado.estadoVerificacion === 'ALERTA_MONTO_DIFERENTE';

    return res.status(201).json({
      ok: true,
      conciliadoAutomaticamente: fueConciliadoAlInstante,
      estadoVerificacion: comprobanteActualizado.estadoVerificacion,
      mensaje: fueDuplicado
        ? 'Alerta: esta referencia bancaria ya fue utilizada en otro pago verificado. El dojo revisará tu comprobante.'
        : fueMontoDiferente
          ? 'Encontramos tu transferencia en el banco, pero el monto acreditado no coincide con el valor de la cuota. Revisa el comprobante o contacta a tu dojo.'
          : fueConciliadoAlInstante
            ? '¡Pago verificado y conciliado automáticamente con el banco! Tu cuota ya figura al día.'
            : 'Comprobante recibido correctamente. Tu cuota quedó en verificación aguardando confirmación bancaria.',
      alumno: {
        id: alumno.id,
        nombreCompleto: alumno.nombreCompleto,
        dni: alumno.dni,
      },
      cuota: {
        ...cuotaActualizada,
        montoEsperado: Number(cuotaActualizada.montoEsperado),
      },
      comprobante: {
        ...comprobanteActualizado,
        montoDetectado: Number(comprobanteActualizado.montoDetectado),
      },
      conciliacion: resultadoConciliacion,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/public/pagos/:id/estado
 * Consulta en tiempo real el estado de verificación de un pago reportado (por comprobanteId o cuotaId)
 * sin exponer datos sensibles del dojo ni de otros alumnos.
 */
export async function obtenerEstadoPagoPublico(req, res, next) {
  try {
    const { id } = req.params;
    if (!id || String(id).trim().length < 5) {
      return res.status(400).json({
        ok: false,
        error: 'Identificador de pago inválido.',
      });
    }

    const comprobante = await prisma.comprobanteAlumno.findUnique({
      where: { id: String(id) },
      select: {
        id: true,
        cuotaId: true,
        montoDetectado: true,
        referenciaBancaria: true,
        numeroOperacionDetectado: true,
        estadoVerificacion: true,
        verificadoEn: true,
        fechaLimiteReporte: true,
        motivoRechazo: true,
        createdAt: true,
        cuota: {
          select: {
            id: true,
            mes: true,
            anio: true,
            estado: true,
            estadoVerificacion: true,
            verificadoEn: true,
          },
        },
        dojo: {
          select: {
            nombre: true,
            slug: true,
            moneda: true,
          },
        },
      },
    });

    if (comprobante) {
      const estadoVerif =
        comprobante.cuota?.estado === 'PAGADA'
          ? 'VERIFICADO'
          : comprobante.estadoVerificacion || 'EN_VERIFICACION';

      return res.json({
        ok: true,
        pago: {
          id: comprobante.id,
          cuotaId: comprobante.cuotaId,
          dojoNombre: comprobante.dojo?.nombre || null,
          dojoSlug: comprobante.dojo?.slug || null,
          moneda: comprobante.dojo?.moneda || null,
          periodo: comprobante.cuota
            ? { mes: comprobante.cuota.mes, anio: comprobante.cuota.anio }
            : null,
          montoReportado: Number(comprobante.montoDetectado),
          referenciaBancaria:
            comprobante.referenciaBancaria || comprobante.numeroOperacionDetectado || null,
          estadoVerificacion: estadoVerif,
          estadoCuota: comprobante.cuota?.estado || null,
          verificadoEn: comprobante.verificadoEn || comprobante.cuota?.verificadoEn || null,
          fechaLimiteReporte: comprobante.fechaLimiteReporte,
          motivoRechazo: comprobante.motivoRechazo || null,
          mensajeEstado: describirEstadoVerificacionPublico(estadoVerif),
          reportadoEn: comprobante.createdAt,
        },
      });
    }

    // Fallback: permitir consulta directa por cuotaId
    const cuota = await prisma.cuota.findUnique({
      where: { id: String(id) },
      select: {
        id: true,
        mes: true,
        anio: true,
        montoEsperado: true,
        estado: true,
        estadoVerificacion: true,
        referenciaBancaria: true,
        verificadoEn: true,
        fechaLimiteReporte: true,
        motivoRechazo: true,
        dojo: {
          select: {
            nombre: true,
            slug: true,
            moneda: true,
          },
        },
      },
    });

    if (!cuota) {
      return res.status(404).json({
        ok: false,
        error: 'No encontramos un reporte de pago con ese identificador.',
      });
    }

    const estadoVerif =
      cuota.estado === 'PAGADA' ? 'VERIFICADO' : cuota.estadoVerificacion || 'EN_VERIFICACION';

    return res.json({
      ok: true,
      pago: {
        id: cuota.id,
        cuotaId: cuota.id,
        dojoNombre: cuota.dojo?.nombre || null,
        dojoSlug: cuota.dojo?.slug || null,
        moneda: cuota.dojo?.moneda || null,
        periodo: { mes: cuota.mes, anio: cuota.anio },
        montoReportado: Number(cuota.montoEsperado),
        referenciaBancaria: cuota.referenciaBancaria || null,
        estadoVerificacion: estadoVerif,
        estadoCuota: cuota.estado,
        verificadoEn: cuota.verificadoEn || null,
        fechaLimiteReporte: cuota.fechaLimiteReporte,
        motivoRechazo: cuota.motivoRechazo || null,
        mensajeEstado: describirEstadoVerificacionPublico(estadoVerif),
      },
    });
  } catch (error) {
    return next(error);
  }
}

function describirEstadoVerificacionPublico(estado) {
  switch (estado) {
    case 'VERIFICADO':
      return '¡Pago verificado! Tu mensualidad ya figura al día.';
    case 'ALERTA_DUPLICADO':
      return 'Esta referencia bancaria ya fue utilizada en otro pago. Contactá a tu dojo para aclararlo.';
    case 'ALERTA_MONTO_DIFERENTE':
      return 'Encontramos tu transferencia en el banco, pero el monto no coincide con el valor de la cuota. Contactá a tu dojo para revisarlo.';
    case 'ALERTA_NO_ENCONTRADO':
      return 'Todavía no recibimos la confirmación bancaria de tu transferencia. Si pasó mucho tiempo, revisá la referencia con tu dojo.';
    case 'RECHAZADO':
      return 'El pago reportado no pudo validarse. Por favor revisá el comprobante y volvé a intentarlo.';
    default:
      return 'Tu comprobante está en verificación automática aguardando la confirmación del banco.';
  }
}

function enmascararDni(dni = '') {
  const limpio = String(dni);
  if (limpio.length <= 3) return limpio;
  return `***.***.${limpio.slice(-3)}`;
}
