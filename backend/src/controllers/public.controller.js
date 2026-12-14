import prisma from '../lib/prisma.js';
import {
  conciliarPagos,
  parsearMontoUniversal,
  parsearNotificacionBancariaUniversal,
} from '../services/conciliacion.service.js';

/**
 * GET /api/public/:slugDojo/info
 * Devuelve los datos públicos de pago del Dojo adaptados a su país y moneda.
 */
export async function obtenerInfoPublicaDojo(req, res) {
  const { dojo } = req;
  return res.json({
    ok: true,
    dojo: {
      nombre: dojo.nombre,
      slug: dojo.slug,
      pais: dojo.pais === 'AR' ? 'AR' : 'VE',
      moneda: dojo.moneda,
      tasaBcv: dojo.tasaBcv !== null && dojo.tasaBcv !== undefined ? Number(dojo.tasaBcv) : null,
      tasaEuro:
        dojo.tasaEuro !== null && dojo.tasaEuro !== undefined ? Number(dojo.tasaEuro) : null,
      datosPagoMovil: dojo.datosPagoMovil,
      identificadorFiscalLabel: dojo.identificadorFiscalLabel,
      datosTransferenciaLabel: dojo.datosTransferenciaLabel,
      aliasCbu: dojo.aliasCbu,
      cbuCvu: dojo.cbuCvu,
      bancoPrincipal: dojo.bancoPrincipal,
      telefonoWhatsapp: dojo.telefonoWhatsapp,
      cuotaMensualBase: Number(dojo.cuotaMensualBase),
      diaVencimientoDefault: dojo.diaVencimientoDefault,
    },
  });
}

/**
 * GET /api/public/:slugDojo/buscar-alumno?q=...
 * Permite al alumno buscarse por DNI o nombre y consultar sus cuotas pendientes/vencidas antes de subir el comprobante.
 */
export async function buscarAlumnoPublico(req, res, next) {
  try {
    const { dojo } = req;
    const queryRaw = String(req.query.q || req.query.dni || req.query.nombre || '').trim();

    if (queryRaw.length < 2) {
      return res.status(400).json({
        ok: false,
        error: 'Ingrese al menos 2 caracteres de su DNI o nombre para buscar.',
      });
    }

    const docNormalizado = queryRaw.toUpperCase().replace(/[\s.]/g, '');
    const soloNumeros = queryRaw.replace(/\D/g, '');

    const ahora = new Date();
    const mesActual = ahora.getMonth() + 1;
    const anioActual = ahora.getFullYear();

    const alumnos = await prisma.alumno.findMany({
      where: {
        dojoId: dojo.id,
        activo: true,
        OR: [
          { dni: { contains: docNormalizado, mode: 'insensitive' } },
          ...(soloNumeros.length >= 4 ? [{ dni: { contains: soloNumeros } }] : []),
          { nombreCompleto: { contains: queryRaw, mode: 'insensitive' } },
        ],
      },
      include: {
        cuotas: {
          orderBy: [{ anio: 'desc' }, { mes: 'desc' }],
          take: 6,
        },
      },
      take: 10,
    });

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

        return {
          id: al.id,
          nombreCompleto: al.nombreCompleto,
          dniParcial: enmascararDni(al.dni),
          dni: al.dni,
          cuotaActual: cuotaActual
            ? {
                id: cuotaActual.id,
                mes: cuotaActual.mes,
                anio: cuotaActual.anio,
                montoEsperado: Number(cuotaActual.montoEsperado),
                estado: cuotaActual.estado,
                fechaPago: cuotaActual.fechaPago,
              }
            : null,
          cuotasPendientes: cuotasPendientes.map((c) => ({
            id: c.id,
            mes: c.mes,
            anio: c.anio,
            montoEsperado: Number(c.montoEsperado),
            estado: c.estado,
          })),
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

    const telefonoPagador =
      (body.telefonoPagador || body.telefonoOrigen || '').toString().trim() || null;
    const documentoPagador =
      (body.documentoPagador || body.cedulaPagador || '').toString().trim() || null;

    const archivoUrl = req.file
      ? `/uploads/comprobantes/${req.file.filename}`
      : body.archivoUrl || `https://storage.tatamipay.com.ar/${dojo.slug}/comprobante-${Date.now()}.pdf`;

    // 4. Registrar ComprobanteAlumno y pasar Cuota a EN_REVISION
    const comprobanteCreado = await prisma.$transaction(async (tx) => {
      const nuevoComp = await tx.comprobanteAlumno.create({
        data: {
          dojoId: dojo.id,
          alumnoId: alumno.id,
          cuotaId: cuota.id,
          archivoUrl,
          montoDetectado,
          numeroOperacionDetectado,
          fechaDetectada,
          remitenteDetectado,
          telefonoPagador,
          documentoPagador,
          estadoValidacion: 'PENDIENTE_BANCO',
        },
      });

      await tx.cuota.update({
        where: { id: cuota.id },
        data: { estado: 'EN_REVISION' },
      });

      return nuevoComp;
    });

    // 5. Disparar motor de conciliación inmediatamente (por si el email del banco ya ingresó antes)
    const resultadoConciliacion = await conciliarPagos(dojo.id);

    const [comprobanteActualizado, cuotaActualizada] = await Promise.all([
      prisma.comprobanteAlumno.findUnique({ where: { id: comprobanteCreado.id } }),
      prisma.cuota.findUnique({ where: { id: cuota.id } }),
    ]);

    const fueConciliadoAlInstante = comprobanteActualizado.estadoValidacion === 'CONCILIADO_AUTO';

    return res.status(201).json({
      ok: true,
      conciliadoAutomaticamente: fueConciliadoAlInstante,
      mensaje: fueConciliadoAlInstante
        ? '¡Pago verificado y conciliado automáticamente con el banco! Tu cuota ya figura al día.'
        : 'Comprobante recibido correctamente. Tu cuota quedó en revisión aguardando confirmación bancaria.',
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

function enmascararDni(dni = '') {
  const limpio = String(dni);
  if (limpio.length <= 3) return limpio;
  return `***.***.${limpio.slice(-3)}`;
}
