import prisma from '../lib/prisma.js';
import { conciliarPagos } from '../services/conciliacion.service.js';
import { decryptSecret, encryptSecret } from '../utils/crypto.js';
import { parseMontoSeguro } from '../utils/montos.js';
import { probarConexionImap } from '../services/imapListener.service.js';
import { sincronizarCuotasMensuales } from '../jobs/mensual.job.js';
import {
  alertaPagoNoVerificado,
  construirWhatsappChatDirectoUrl,
  pagoVerificado,
  recordatorioCobro,
} from '../utils/whatsappTemplates.js';
import {
  calcularConversionConTasas,
  obtenerTasasPorPais,
} from '../services/tasas.service.js';
import {
  desconectarGmail,
  esGoogleOAuthConfigurado,
  generarUrlAutorizacion,
  procesarCallback,
  sincronizarCorreosGmail,
} from '../services/gmailOAuth.service.js';
import { obtenerUrlComprobante } from '../services/storage.service.js';

/**
 * GET /api/dojos/:slugDojo/dashboard
 * Resumen financiero mensual en ARS (Total recaudado, Total pendiente, Cantidad de alumnos al día,
 * Cantidad de alumnos vencidos/morosos) y lista completa de alumnos con el estado de su cuota actual.
 */
export async function obtenerDashboardDojo(req, res, next) {
  try {
    const { dojo } = req;
    const ahora = new Date();
    const mes = req.query.mes ? Number.parseInt(req.query.mes, 10) : ahora.getMonth() + 1;
    const anio = req.query.anio ? Number.parseInt(req.query.anio, 10) : ahora.getFullYear();

    if (!Number.isInteger(mes) || mes < 1 || mes > 12 || !Number.isInteger(anio)) {
      return res.status(400).json({
        ok: false,
        error: 'Parámetros de período inválidos (`mes` debe ser 1-12 y `anio` numérico).',
      });
    }

    const [alumnos, ultimoMovimiento, resTasas] = await Promise.all([
      prisma.alumno.findMany({
        where: {
          dojoId: dojo.id,
          activo: true,
        },
        include: {
          cuotas: {
            where: { mes, anio },
            include: {
              comprobantes: {
                orderBy: { createdAt: 'desc' },
                take: 1,
              },
              movimientosBancarios: {
                orderBy: { fechaAcreditacion: 'desc' },
                take: 1,
              },
            },
          },
        },
        orderBy: { nombreCompleto: 'asc' },
      }),
      prisma.movimientoBancario.findFirst({
        where: { dojoId: dojo.id },
        orderBy: { fechaAcreditacion: 'desc' },
        select: { fechaAcreditacion: true, createdAt: true },
      }),
      obtenerTasasPorPais(dojo.pais === 'AR' ? 'AR' : 'VE').catch(() => ({ tasas: [] })),
    ]);
    const tasasPais = resTasas.tasas || [];

    let totalRecaudado = 0;
    let totalPendiente = 0;
    let totalVencido = 0;
    let totalEnRevision = 0;
    let cantidadAlumnosAlDia = 0;
    let cantidadAlumnosVencidos = 0;
    let cantidadAlumnosPendientes = 0;
    let cantidadAlumnosEnRevision = 0;

    const listaAlumnos = await Promise.all(
      alumnos.map(async (alumno) => {
        const cuotaMes = alumno.cuotas[0] || null;
        const montoCuota = cuotaMes ? Number(cuotaMes.montoEsperado) : Number(dojo.cuotaMensualBase);
        const estadoCuota = cuotaMes ? cuotaMes.estado : 'SIN_CUOTA_GENERADA';

        if (cuotaMes) {
          if (cuotaMes.estado === 'PAGADA') {
            totalRecaudado += montoCuota;
            cantidadAlumnosAlDia += 1;
          } else if (cuotaMes.estado === 'VENCIDA') {
            totalPendiente += montoCuota;
            totalVencido += montoCuota;
            cantidadAlumnosVencidos += 1;
          } else if (cuotaMes.estado === 'EN_REVISION') {
            totalPendiente += montoCuota;
            totalEnRevision += montoCuota;
            cantidadAlumnosPendientes += 1;
            cantidadAlumnosEnRevision += 1;
          } else if (cuotaMes.estado === 'PENDIENTE') {
            totalPendiente += montoCuota;
            cantidadAlumnosPendientes += 1;
          }
        }

        const ultimoComprobante = cuotaMes?.comprobantes?.[0] || null;
        const movimientoConciliado = cuotaMes?.movimientosBancarios?.[0] || null;
        const conversionCuota = cuotaMes
          ? calcularConversionConTasas(montoCuota, dojo, tasasPais)
          : null;
        const archivoUrlResuelto = ultimoComprobante?.archivoUrl
          ? await obtenerUrlComprobante(ultimoComprobante.archivoUrl)
          : null;

        return {
          id: alumno.id,
          nombreCompleto: alumno.nombreCompleto,
          dni: alumno.dni,
          telefono: alumno.telefono,
          email: alumno.email,
          titularesAlternativos: alumno.titularesAlternativos,
          diaVencimientoEfectivo: alumno.diaVencimientoPersonal ?? dojo.diaVencimientoDefault,
          diaVencimientoPersonal: alumno.diaVencimientoPersonal,
          activo: alumno.activo,
          cuotaActual: cuotaMes
            ? {
                id: cuotaMes.id,
                mes: cuotaMes.mes,
                anio: cuotaMes.anio,
                montoEsperado: montoCuota,
                montoLocalCalculado: conversionCuota?.montoLocalCalculado ?? null,
                tasaAplicada: conversionCuota?.tasaAplicada ?? null,
                estado: estadoCuota,
                estadoVerificacion: cuotaMes.estadoVerificacion,
                referenciaBancaria:
                  cuotaMes.referenciaBancaria || ultimoComprobante?.referenciaBancaria || null,
                fechaLimiteReporte: cuotaMes.fechaLimiteReporte,
                verificadoEn: cuotaMes.verificadoEn,
                motivoRechazo: cuotaMes.motivoRechazo,
                fechaPago: cuotaMes.fechaPago,
                ultimoComprobante: ultimoComprobante
                  ? {
                      id: ultimoComprobante.id,
                      archivoUrl: archivoUrlResuelto,
                      montoDetectado: Number(ultimoComprobante.montoDetectado),
                      numeroOperacionDetectado: ultimoComprobante.numeroOperacionDetectado,
                      referenciaBancaria: ultimoComprobante.referenciaBancaria,
                      metodoPago: ultimoComprobante.metodoPago || null,
                      bancoOrigen: ultimoComprobante.bancoOrigen || null,
                      telefonoPagador: ultimoComprobante.telefonoPagador || null,
                      documentoPagador: ultimoComprobante.documentoPagador || null,
                      aprobadoManualmente: Boolean(ultimoComprobante.aprobadoManualmente),
                      observaciones: ultimoComprobante.observaciones || null,
                      estadoValidacion: ultimoComprobante.estadoValidacion,
                      estadoVerificacion: ultimoComprobante.estadoVerificacion,
                      motivoRechazo: ultimoComprobante.motivoRechazo,
                      createdAt: ultimoComprobante.createdAt,
                    }
                  : null,
                movimientoConciliado: movimientoConciliado
                  ? {
                      id: movimientoConciliado.id,
                      bancoOrigen: movimientoConciliado.bancoOrigen,
                      numeroOperacion: movimientoConciliado.numeroOperacion,
                      remitenteNombre: movimientoConciliado.remitenteNombre,
                      fechaAcreditacion: movimientoConciliado.fechaAcreditacion,
                    }
                  : null,
              }
            : null,
        };
      })
    );

    const totalEsperado = totalRecaudado + totalPendiente;
    const porcentajeCobranza =
      totalEsperado > 0 ? Math.round((totalRecaudado / totalEsperado) * 1000) / 10 : 0;

    const imapUserEnv = (process.env.IMAP_USER || '').trim();
    const imapPassEnv = (process.env.IMAP_PASS || '').trim();
    const gmailActivo = Boolean(dojo.gmailConectado);
    const imapPropioActivo = Boolean(dojo.imapUser && dojo.imapPassEncrypted);
    const imapMaestroActivo = Boolean(imapUserEnv && imapPassEnv);

    const tasaUsdAuto = tasasPais.find((t) => t.codigo === 'USD_BCV')?.valor ?? null;
    const tasaEurAuto = tasasPais.find((t) => t.codigo === 'EUR_BCV')?.valor ?? null;

    return res.json({
      ok: true,
      dojo: {
        id: dojo.id,
        nombre: dojo.nombre,
        slug: dojo.slug,
        pais: dojo.pais === 'AR' ? 'AR' : 'VE',
        moneda: dojo.moneda,
        tasaBcv:
          dojo.tasaBcv !== null && dojo.tasaBcv !== undefined ? Number(dojo.tasaBcv) : tasaUsdAuto,
        tasaEuro:
          dojo.tasaEuro !== null && dojo.tasaEuro !== undefined
            ? Number(dojo.tasaEuro)
            : tasaEurAuto,
        datosPagoMovil: dojo.datosPagoMovil,
        identificadorFiscalLabel: dojo.identificadorFiscalLabel,
        datosTransferenciaLabel: dojo.datosTransferenciaLabel,
        aliasCbu: dojo.aliasCbu,
        cbuCvu: dojo.cbuCvu,
        bancoPrincipal: dojo.bancoPrincipal,
        emailReceptor: dojo.emailReceptor,
        telefonoWhatsapp: dojo.telefonoWhatsapp,
        cuotaMensualBase: Number(dojo.cuotaMensualBase),
        diaVencimientoDefault: dojo.diaVencimientoDefault,
        nombreEncargado: dojo.nombreEncargado || null,
        pagoMovilBanco: dojo.pagoMovilBanco || null,
        pagoMovilTelefono: dojo.pagoMovilTelefono || null,
        pagoMovilCedula: dojo.pagoMovilCedula || null,
        onboardingCompletado: Boolean(dojo.onboardingCompletado),
        imapConfigurado: imapPropioActivo,
        imapHost: dojo.imapHost || null,
        imapPort: dojo.imapPort || 993,
        imapUser: dojo.imapUser || null,
        gmailConectado: gmailActivo,
        gmailEmail: dojo.gmailEmail || null,
        gmailUltimoChequeo: dojo.gmailUltimoChequeo || null,
        googleOAuthDisponible: esGoogleOAuthConfigurado(),
      },
      estadoAutomatizacion: {
        buzonActivo: gmailActivo || imapPropioActivo || imapMaestroActivo,
        tipoConexion: gmailActivo
          ? 'GMAIL_OAUTH'
          : imapPropioActivo
            ? 'CORREO_PROPIO_DOJO'
            : imapMaestroActivo
              ? 'BUZON_MAESTRO'
              : 'MANUAL',
        correoConectado: gmailActivo
          ? dojo.gmailEmail
          : imapPropioActivo
            ? dojo.imapUser
            : imapUserEnv || null,
        correoMaestro: imapUserEnv || null,
        ultimoMovimientoRecibido:
          ultimoMovimiento?.fechaAcreditacion || ultimoMovimiento?.createdAt || null,
      },
      periodo: {
        mes,
        anio,
      },
      resumen: {
        moneda: dojo.moneda || 'USD',
        pais: dojo.pais || 'VE',
        totalRecaudado: Math.round(totalRecaudado * 100) / 100,
        totalPendiente: Math.round(totalPendiente * 100) / 100,
        totalVencido: Math.round(totalVencido * 100) / 100,
        totalEnRevision: Math.round(totalEnRevision * 100) / 100,
        totalEsperado: Math.round(totalEsperado * 100) / 100,
        porcentajeCobranza,
        totalAlumnosActivos: alumnos.length,
        cantidadAlumnosAlDia,
        cantidadAlumnosPendientes,
        cantidadAlumnosEnRevision,
        cantidadAlumnosVencidos,
      },
      alumnos: listaAlumnos,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/dojos/:slugDojo/movimientos
 * Lista de ingresos bancarios recibidos y alertas de discrepancias o comprobantes sin respaldo bancario.
 */
export async function listarMovimientosYAlertas(req, res, next) {
  try {
    const { dojo } = req;
    const filtroConciliado =
      req.query.conciliado === 'true'
        ? true
        : req.query.conciliado === 'false'
          ? false
          : undefined;

    const [movimientos, comprobantesConAlerta] = await Promise.all([
      prisma.movimientoBancario.findMany({
        where: {
          dojoId: dojo.id,
          ...(filtroConciliado !== undefined ? { conciliado: filtroConciliado } : {}),
        },
        include: {
          cuota: {
            include: {
              alumno: {
                select: {
                  id: true,
                  nombreCompleto: true,
                  dni: true,
                },
              },
            },
          },
        },
        orderBy: { fechaAcreditacion: 'desc' },
      }),
      prisma.comprobanteAlumno.findMany({
        where: {
          dojoId: dojo.id,
          estadoValidacion: { in: ['DISCREPANCIA', 'PENDIENTE_BANCO'] },
        },
        include: {
          alumno: {
            select: {
              id: true,
              nombreCompleto: true,
              dni: true,
              telefono: true,
            },
          },
          cuota: {
            select: {
              id: true,
              mes: true,
              anio: true,
              montoEsperado: true,
              estado: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const movimientosFormateados = movimientos.map((m) => ({
      id: m.id,
      bancoOrigen: m.bancoOrigen,
      moneda: m.moneda || dojo.moneda || 'USD',
      monto: Number(m.monto),
      remitenteNombre: m.remitenteNombre,
      remitenteCuitCuil: m.remitenteCuitCuil,
      numeroOperacion: m.numeroOperacion,
      fechaAcreditacion: m.fechaAcreditacion,
      conciliado: m.conciliado,
      cuotaId: m.cuotaId,
      alumnoConciliado: m.cuota?.alumno || null,
      periodoCuota: m.cuota ? `${String(m.cuota.mes).padStart(2, '0')}/${m.cuota.anio}` : null,
      rawTextoCorreo: m.rawTextoCorreo,
      createdAt: m.createdAt,
    }));

    const alertasDiscrepancias = await Promise.all(
      comprobantesConAlerta.map(async (c) => ({
        comprobanteId: c.id,
        tipoAlerta:
          c.estadoValidacion === 'DISCREPANCIA'
            ? 'MONTO_DIFERENTE_AL_ACREDITADO'
            : 'AGUARDANDO_IMPACTO_BANCARIO',
        severidad: c.estadoValidacion === 'DISCREPANCIA' ? 'ALTA' : 'MEDIA',
        estadoValidacion: c.estadoValidacion,
        archivoUrl: await obtenerUrlComprobante(c.archivoUrl),
        montoDetectado: Number(c.montoDetectado),
        numeroOperacionDetectado: c.numeroOperacionDetectado,
        remitenteDetectado: c.remitenteDetectado,
        fechaDetectada: c.fechaDetectada,
        createdAt: c.createdAt,
        alumno: c.alumno,
        cuota: c.cuota
          ? {
              ...c.cuota,
              montoEsperado: Number(c.cuota.montoEsperado),
            }
          : null,
      }))
    );

    const totalIngresosSinConciliar = movimientosFormateados
      .filter((m) => !m.conciliado)
      .reduce((acc, m) => acc + m.monto, 0);

    return res.json({
      ok: true,
      resumenMovimientos: {
        moneda: dojo.moneda || 'USD',
        totalMovimientos: movimientosFormateados.length,
        conciliados: movimientosFormateados.filter((m) => m.conciliado).length,
        sinConciliar: movimientosFormateados.filter((m) => !m.conciliado).length,
        montoSinConciliarARS: Math.round(totalIngresosSinConciliar * 100) / 100,
        cantidadAlertasDiscrepancia: alertasDiscrepancias.filter(
          (a) => a.estadoValidacion === 'DISCREPANCIA'
        ).length,
        cantidadComprobantesPendientesBanco: alertasDiscrepancias.filter(
          (a) => a.estadoValidacion === 'PENDIENTE_BANCO'
        ).length,
      },
      movimientos: movimientosFormateados,
      alertasDiscrepancias,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/dojos/:slugDojo/conciliar
 * Permite disparar manualmente una corrida del motor de conciliación para el dojo.
 */
export async function ejecutarConciliacionManual(req, res, next) {
  try {
    const { dojo } = req;
    const resultado = await conciliarPagos(dojo.id);
    return res.json({
      ok: true,
      resultado,
    });
  } catch (error) {
    return next(error);
  }
}

const BANCOS_POR_PAIS = {
  VE: [
    '0102 - Banco de Venezuela (BDV)',
    '0134 - Banesco',
    '0105 - Banco Mercantil',
    '0108 - BBVA Provincial',
    '0172 - Bancamiga',
    '0191 - Banco Nacional de Crédito (BNC)',
    '0174 - Banplus',
    '0115 - Banco Exterior',
    '0175 - Banco Bicentenario',
    '0163 - Banco del Tesoro',
    '0151 - BFC (Banco Fondo Común)',
    '0128 - Banco Caroní',
    '0171 - Banco Activo',
    '0114 - Bancaribe',
    '0156 - 100% Banco',
    '0138 - Banco Plaza',
    '0137 - Sofitasa',
    '0169 - Mi Banco',
    '0157 - DelSur',
    '0168 - Bancrecer',
  ],
  AR: [
    'Mercado Pago',
    'Banco Galicia',
    'Banco Santander',
    'BBVA Argentina',
    'Banco Macro',
    'Banco Nación (BNA)',
    'Banco Provincia',
    'Banco Ciudad',
    'Brubank',
    'Ualá',
    'Naranja X',
    'Personal Pay',
    'Banco ICBC',
    'Banco HSBC',
    'Banco Patagonia',
    'Banco Supervielle',
    'Banco Credicoop',
  ],
};

function bancoPerteneceAPais(banco, pais) {
  if (!banco) return false;
  const lista = BANCOS_POR_PAIS[pais === 'AR' ? 'AR' : 'VE'] || [];
  const norm = String(banco).trim().toLowerCase();
  return lista.some((b) => b.toLowerCase() === norm || b.toLowerCase().includes(norm));
}

/**
 * PATCH /api/dojos/:slugDojo/config
 * Permite al dueño/a del dojo actualizar los parámetros comerciales y bancarios de su academia.
 */
export async function actualizarConfiguracionDojo(req, res, next) {
  try {
    const { dojo } = req;
    const body = req.body || {};
    const data = {};

    const paisAnterior = dojo.pais === 'AR' ? 'AR' : 'VE';
    const paisFinal =
      body.pais !== undefined ? String(body.pais).trim().toUpperCase() : paisAnterior;
    const cambioDePais = body.pais !== undefined && paisFinal !== paisAnterior;

    if (body.nombre !== undefined) {
      const nombreLimpio = String(body.nombre).trim();
      if (!nombreLimpio) {
        return res.status(400).json({ ok: false, error: 'El nombre del dojo no puede estar vacío.' });
      }
      data.nombre = nombreLimpio;
    }

    if (body.slug !== undefined) {
      const slugNorm = String(body.slug || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40);

      if (!slugNorm || slugNorm.length < 2) {
        return res.status(400).json({
          ok: false,
          error: 'El enlace público (slug) debe tener al menos 2 caracteres alfanuméricos.',
        });
      }

      if (slugNorm !== dojo.slug) {
        const slugOcupado = await prisma.dojo.findUnique({ where: { slug: slugNorm } });
        if (slugOcupado && slugOcupado.id !== dojo.id) {
          return res.status(409).json({
            ok: false,
            error: `El enlace "/pagar/${slugNorm}" ya está en uso por otra academia. Elige otro.`,
          });
        }
        data.slug = slugNorm;
      }
    }

    if (body.nombreEncargado !== undefined) {
      data.nombreEncargado = body.nombreEncargado ? String(body.nombreEncargado).trim() : null;
    }

    if (body.pagoMovilBanco !== undefined) {
      data.pagoMovilBanco = body.pagoMovilBanco ? String(body.pagoMovilBanco).trim() : null;
    }

    if (body.pagoMovilTelefono !== undefined) {
      data.pagoMovilTelefono = body.pagoMovilTelefono ? String(body.pagoMovilTelefono).trim() : null;
    }

    if (body.pagoMovilCedula !== undefined) {
      data.pagoMovilCedula = body.pagoMovilCedula
        ? String(body.pagoMovilCedula).trim().toUpperCase()
        : null;
    }

    if (body.onboardingCompletado !== undefined) {
      data.onboardingCompletado = Boolean(body.onboardingCompletado);
    }

    if (body.pais !== undefined) {
      if (!['VE', 'AR'].includes(paisFinal)) {
        return res.status(400).json({
          ok: false,
          error: 'La modalidad regional del dojo debe ser exclusivamente "VE" (Venezuela) o "AR" (Argentina).',
        });
      }
      data.pais = paisFinal;

      // Limpieza estricta al cambiar de país para no mezclar bancos, monedas ni etiquetas
      if (cambioDePais) {
        if (paisFinal === 'AR') {
          data.moneda = 'ARS';
          data.identificadorFiscalLabel = 'DNI / CUIT / CUIL';
          data.datosTransferenciaLabel = 'Alias / CBU / CVU';
          data.datosPagoMovil = null;
          data.pagoMovilBanco = null;
          data.pagoMovilTelefono = null;
          data.pagoMovilCedula = null;
          data.tasaBcv = null;
          data.tasaEuro = null;
        } else {
          data.moneda = 'USD';
          data.identificadorFiscalLabel = 'Cédula / RIF';
          data.datosTransferenciaLabel = 'Pago Móvil / Cuenta Bancaria';
          data.cbuCvu = '';
        }

        const bancoEvaluar =
          body.bancoPrincipal !== undefined ? body.bancoPrincipal : dojo.bancoPrincipal;
        if (!bancoPerteneceAPais(bancoEvaluar, paisFinal)) {
          data.bancoPrincipal = BANCOS_POR_PAIS[paisFinal][0];
        }
      }
    }

    if (body.moneda !== undefined) {
      const monedaLimpia = String(body.moneda).trim().toUpperCase();
      const permitidas = paisFinal === 'AR' ? ['ARS'] : ['USD', 'VES', 'EUR'];
      if (!permitidas.includes(monedaLimpia)) {
        return res.status(400).json({
          ok: false,
          error: `Moneda no válida para modalidad ${paisFinal}. Permitidas: ${permitidas.join(', ')}.`,
        });
      }
      data.moneda = monedaLimpia;
    }

    if (body.tasaBcv !== undefined) {
      if (body.tasaBcv === null || body.tasaBcv === '') {
        data.tasaBcv = null;
      } else {
        const tasa = parseMontoSeguro(body.tasaBcv, { decimales: 4 });
        if (!tasa || tasa <= 0) {
          return res.status(400).json({ ok: false, error: 'La tasa BCV USD debe ser mayor a 0.' });
        }
        data.tasaBcv = tasa;
      }
    }

    if (body.tasaEuro !== undefined) {
      if (body.tasaEuro === null || body.tasaEuro === '') {
        data.tasaEuro = null;
      } else {
        const tasa = parseMontoSeguro(body.tasaEuro, { decimales: 4 });
        if (!tasa || tasa <= 0) {
          return res.status(400).json({ ok: false, error: 'La tasa Euro BCV debe ser mayor a 0.' });
        }
        data.tasaEuro = tasa;
      }
    }

    if (body.datosPagoMovil !== undefined) {
      const pmLimpio =
        body.datosPagoMovil === null
          ? ''
          : typeof body.datosPagoMovil === 'object'
            ? JSON.stringify(body.datosPagoMovil)
            : String(body.datosPagoMovil).trim();
      data.datosPagoMovil = pmLimpio || null;
    }

    if (body.identificadorFiscalLabel !== undefined) {
      const labelDoc = String(body.identificadorFiscalLabel).trim();
      if (labelDoc) data.identificadorFiscalLabel = labelDoc;
    }

    if (body.datosTransferenciaLabel !== undefined) {
      const labelTransf = String(body.datosTransferenciaLabel).trim();
      if (labelTransf) data.datosTransferenciaLabel = labelTransf;
    }

    if (body.aliasCbu !== undefined) {
      const aliasVal = String(body.aliasCbu).trim();
      data.aliasCbu = paisFinal === 'AR' ? aliasVal.toUpperCase() : aliasVal;
    }

    if (body.cbuCvu !== undefined) {
      data.cbuCvu = String(body.cbuCvu).trim();
    }

    if (body.bancoPrincipal !== undefined) {
      const bancoLimpio = String(body.bancoPrincipal).trim();
      data.bancoPrincipal = bancoPerteneceAPais(bancoLimpio, paisFinal)
        ? bancoLimpio
        : BANCOS_POR_PAIS[paisFinal][0];
    }

    if (body.emailReceptor !== undefined) {
      const correoLimpio = String(body.emailReceptor).trim().toLowerCase();
      if (!correoLimpio || !correoLimpio.includes('@')) {
        return res.status(400).json({
          ok: false,
          error: 'Ingresá un correo receptor válido para las notificaciones bancarias.',
        });
      }
      data.emailReceptor = correoLimpio;
    }

    if (body.telefonoWhatsapp !== undefined) {
      const telLimpio = body.telefonoWhatsapp === null ? '' : String(body.telefonoWhatsapp).trim();
      data.telefonoWhatsapp = telLimpio || null;
    }

    if (body.cuotaMensualBase !== undefined) {
      const monto = parseMontoSeguro(body.cuotaMensualBase, { decimales: 2 });
      if (!monto || monto <= 0) {
        return res.status(400).json({
          ok: false,
          error: 'El valor de la cuota mensual base debe ser un importe mayor a 0.',
        });
      }
      data.cuotaMensualBase = monto;
    }

    if (body.diaVencimientoDefault !== undefined) {
      const dia = Number.parseInt(body.diaVencimientoDefault, 10);
      if (!Number.isInteger(dia) || dia < 1 || dia > 28) {
        return res.status(400).json({
          ok: false,
          error: 'El día de vencimiento por defecto debe estar entre 1 y 28.',
        });
      }
      data.diaVencimientoDefault = dia;
    }

    // Configuración IMAP propia del dojo (100% gratis usando Gmail/Outlook App Password)
    if (body.desconectarImap === true) {
      data.imapHost = null;
      data.imapPort = null;
      data.imapUser = null;
      data.imapPassEncrypted = null;
    } else {
      if (body.imapHost !== undefined) {
        const hostLimpio = String(body.imapHost || '').trim();
        data.imapHost = hostLimpio || null;
      }
      if (body.imapPort !== undefined) {
        const puerto = Number.parseInt(body.imapPort, 10);
        data.imapPort = Number.isInteger(puerto) && puerto > 0 ? puerto : 993;
      }
      if (body.imapUser !== undefined) {
        const userLimpio = String(body.imapUser || '').trim().toLowerCase();
        data.imapUser = userLimpio || null;
        if (userLimpio && !body.emailReceptor) {
          data.emailReceptor = userLimpio;
        }
      }
      if (body.imapPassword !== undefined && String(body.imapPassword).trim() !== '') {
        data.imapPassEncrypted = encryptSecret(String(body.imapPassword).trim());
      }
    }

    const ahora = new Date();
    const mesActual = ahora.getMonth() + 1;
    const anioActual = ahora.getFullYear();

    const cambioPrecioOMoneda =
      data.cuotaMensualBase !== undefined ||
      data.moneda !== undefined ||
      data.pais !== undefined ||
      data.tasaBcv !== undefined ||
      data.tasaEuro !== undefined;

    let cuotasActualizadas = 0;

    const dojoActualizado = await prisma.$transaction(async (tx) => {
      const actualizado = await tx.dojo.update({
        where: { id: dojo.id },
        data,
      });

      if (cambioPrecioOMoneda && body.actualizarCuotasPendientesMesActual !== false) {
        const resUpdate = await tx.cuota.updateMany({
          where: {
            dojoId: dojo.id,
            mes: mesActual,
            anio: anioActual,
            estado: { in: ['PENDIENTE', 'VENCIDA'] },
            estadoVerificacion: { notIn: ['VERIFICADO'] },
          },
          data: {
            montoEsperado: actualizado.cuotaMensualBase,
          },
        });
        cuotasActualizadas = resUpdate.count || 0;
      }

      return actualizado;
    });

    const { imapPassEncrypted: _omitido, ...dojoSeguro } = dojoActualizado;

    return res.json({
      ok: true,
      mensaje:
        cuotasActualizadas > 0
          ? `Configuración guardada y ${cuotasActualizadas} cuota(s) pendiente(s) del mes actualizadas.`
          : 'Configuración del dojo guardada correctamente.',
      cuotasActualizadas,
      dojo: {
        ...dojoSeguro,
        imapConfigurado: Boolean(dojoActualizado.imapUser && dojoActualizado.imapPassEncrypted),
        cuotaMensualBase: Number(dojoActualizado.cuotaMensualBase),
        tasaBcv:
          dojoActualizado.tasaBcv !== null && dojoActualizado.tasaBcv !== undefined
            ? Number(dojoActualizado.tasaBcv)
            : null,
        tasaEuro:
          dojoActualizado.tasaEuro !== null && dojoActualizado.tasaEuro !== undefined
            ? Number(dojoActualizado.tasaEuro)
            : null,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/dojos/:slugDojo/probar-imap
 * Prueba la conexión IMAP con las credenciales ingresadas (o las guardadas) sin guardar cambios todavía.
 */
export async function probarConexionImapDojo(req, res, next) {
  try {
    const { dojo } = req;
    const body = req.body || {};

    const host = String(body.imapHost || dojo.imapHost || 'imap.gmail.com').trim();
    const port = Number.parseInt(body.imapPort || dojo.imapPort || 993, 10) || 993;
    const user = String(body.imapUser || dojo.imapUser || '').trim();
    const passIngresada = String(body.imapPassword || '').trim();
    const pass = passIngresada || (dojo.imapPassEncrypted ? decryptSecret(dojo.imapPassEncrypted) : '');

    if (!user || !pass) {
      return res.status(400).json({
        ok: false,
        error: 'Ingresá tu correo y tu Contraseña de Aplicación (App Password) para probar la conexión.',
      });
    }

    const resultado = await probarConexionImap({ host, port, user, pass });
    return res.status(resultado.ok ? 200 : 400).json(resultado);
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/dojos/:slugDojo/sincronizar-cuotas
 * Ejecuta manualmente la generación de cuotas del mes actual y marca vencidas las cuotas impagas vencidas.
 */
export async function sincronizarCuotasDojo(req, res, next) {
  try {
    const { dojo } = req;
    const resultado = await sincronizarCuotasMensuales(dojo.id);
    return res.json({
      ok: true,
      mensaje: `Sincronización completada: ${resultado.cuotasCreadas} creadas, ${resultado.cuotasActualizadas} actualizadas y ${resultado.cuotasMarcadasInsolventes} vencidas.`,
      resultado,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/dojos/:slugDojo/cuotas/:cuotaId/monto
 * Permite corregir puntualmente el monto de una cuota PENDIENTE o VENCIDA.
 */
export async function actualizarMontoCuotaDojo(req, res, next) {
  try {
    const { dojo } = req;
    const { cuotaId } = req.params;
    const montoNuevo = parseMontoSeguro(req.body?.montoEsperado ?? req.body?.monto, {
      decimales: 2,
    });

    if (!montoNuevo || montoNuevo <= 0) {
      return res.status(400).json({
        ok: false,
        error: 'Ingresa un monto válido mayor a 0.',
      });
    }

    const cuota = await prisma.cuota.findFirst({
      where: { id: String(cuotaId), dojoId: dojo.id },
    });

    if (!cuota) {
      return res.status(404).json({
        ok: false,
        error: 'Cuota no encontrada en este dojo.',
      });
    }

    if (!['PENDIENTE', 'VENCIDA'].includes(cuota.estado)) {
      return res.status(409).json({
        ok: false,
        error: 'Solo se puede editar el monto de cuotas en estado Pendiente o Vencida.',
      });
    }

    const actualizada = await prisma.cuota.update({
      where: { id: cuota.id },
      data: { montoEsperado: montoNuevo },
    });

    return res.json({
      ok: true,
      mensaje: 'Monto de la cuota actualizado correctamente.',
      cuota: {
        ...actualizada,
        montoEsperado: Number(actualizada.montoEsperado),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/dojos/:slugDojo/alumnos/:alumnoId/pago-manual
 * Registra el cobro manual en efectivo (o presencial en el tatami) de la cuota del alumno.
 */
export async function registrarPagoManualEfectivo(req, res, next) {
  try {
    const { dojo } = req;
    const { alumnoId } = req.params;
    const { cuotaId, medioPago = 'Efectivo en Tatami', observacion = '' } = req.body || {};

    const alumno = await prisma.alumno.findFirst({
      where: { id: alumnoId, dojoId: dojo.id },
    });

    if (!alumno) {
      return res.status(404).json({
        ok: false,
        error: 'Alumno no encontrado en este dojo.',
      });
    }

    const ahora = new Date();
    const mesActual = ahora.getMonth() + 1;
    const anioActual = ahora.getFullYear();

    let cuota = null;
    if (cuotaId) {
      cuota = await prisma.cuota.findFirst({
        where: { id: String(cuotaId), dojoId: dojo.id, alumnoId: alumno.id },
      });
    } else {
      cuota = await prisma.cuota.findFirst({
        where: {
          dojoId: dojo.id,
          alumnoId: alumno.id,
          mes: mesActual,
          anio: anioActual,
        },
      });
    }

    if (!cuota) {
      cuota = await prisma.cuota.create({
        data: {
          dojoId: dojo.id,
          alumnoId: alumno.id,
          mes: mesActual,
          anio: anioActual,
          montoEsperado: dojo.cuotaMensualBase,
          estado: 'PENDIENTE',
        },
      });
    }

    if (cuota.estado === 'PAGADA') {
      return res.status(409).json({
        ok: false,
        error: 'La cuota seleccionada ya se encuentra registrada como PAGADA.',
      });
    }

    const numeroOpManual = `EFECTIVO-${ahora.getTime().toString().slice(-8)}`;

    const resultado = await prisma.$transaction(async (tx) => {
      const cuotaPagada = await tx.cuota.update({
        where: { id: cuota.id },
        data: {
          estado: 'PAGADA',
          fechaPago: ahora,
        },
      });

      const movManual = await tx.movimientoBancario.create({
        data: {
          dojoId: dojo.id,
          bancoOrigen: medioPago,
          moneda: dojo.moneda || 'USD',
          monto: cuota.montoEsperado,
          remitenteNombre: `${alumno.nombreCompleto} (Pago presencial)`,
          remitenteCuitCuil: null,
          numeroOperacion: numeroOpManual,
          fechaAcreditacion: ahora,
          rawTextoCorreo: `Cobro manual registrado en administración por el Sensei. Medio: ${medioPago}. ${observacion}`.trim(),
          conciliado: true,
          cuotaId: cuota.id,
        },
      });

      await tx.comprobanteAlumno.updateMany({
        where: {
          cuotaId: cuota.id,
          estadoValidacion: { in: ['PENDIENTE_BANCO', 'DISCREPANCIA'] },
        },
        data: {
          estadoValidacion: 'CONCILIADO_AUTO',
        },
      });

      return { cuotaPagada, movManual };
    });

    return res.status(200).json({
      ok: true,
      mensaje: `Pago manual registrado para ${alumno.nombreCompleto}. Cuota al día.`,
      cuota: {
        ...resultado.cuotaPagada,
        montoEsperado: Number(resultado.cuotaPagada.montoEsperado),
      },
      movimiento: {
        ...resultado.movManual,
        monto: Number(resultado.movManual.monto),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/dojos/:slugDojo/dashboard/resumen
 * Devuelve el dashboard simplificado en 3 bloques accionables:
 *  - alertas: ALERTA_NO_ENCONTRADO y ALERTA_DUPLICADO
 *  - porCobrar: vencidos o pendientes / próximos a vencer, cada uno con `whatsappLink` listo
 *  - confirmados: pagos verificados / al día
 */
export async function obtenerDashboardResumido(req, res, next) {
  try {
    const { dojo } = req;
    const ahora = new Date();
    const mes = req.query.mes ? Number.parseInt(req.query.mes, 10) : ahora.getMonth() + 1;
    const anio = req.query.anio ? Number.parseInt(req.query.anio, 10) : ahora.getFullYear();

    if (!Number.isInteger(mes) || mes < 1 || mes > 12 || !Number.isInteger(anio)) {
      return res.status(400).json({
        ok: false,
        error: 'Parámetros de período inválidos (`mes` debe ser 1-12 y `anio` numérico).',
      });
    }

    const [alumnos, resTasas] = await Promise.all([
      prisma.alumno.findMany({
        where: { dojoId: dojo.id, activo: true },
        include: {
          cuotas: {
            where: { mes, anio },
            include: {
              comprobantes: {
                orderBy: { createdAt: 'desc' },
                take: 1,
              },
              movimientosBancarios: {
                orderBy: { fechaAcreditacion: 'desc' },
                take: 1,
              },
            },
          },
        },
        orderBy: { nombreCompleto: 'asc' },
      }),
      obtenerTasasPorPais(dojo.pais === 'AR' ? 'AR' : 'VE').catch(() => ({ tasas: [] })),
    ]);
    const tasasPais = resTasas.tasas || [];

    const alertas = [];
    const porCobrar = [];
    const confirmados = [];

    for (const alumno of alumnos) {
      const cuota = alumno.cuotas[0] || null;
      const comp = cuota?.comprobantes?.[0] || null;
      const mov = cuota?.movimientosBancarios?.[0] || null;
      const monto = cuota ? Number(cuota.montoEsperado) : Number(dojo.cuotaMensualBase);
      const conversion = calcularConversionConTasas(monto, dojo, tasasPais);

      const estadoVerif =
        comp?.estadoVerificacion || cuota?.estadoVerificacion || 'EN_VERIFICACION';
      const referencia =
        comp?.referenciaBancaria ||
        cuota?.referenciaBancaria ||
        comp?.numeroOperacionDetectado ||
        mov?.numeroOperacion ||
        null;

      const archivoUrlResuelto = comp?.archivoUrl
        ? await obtenerUrlComprobante(comp.archivoUrl)
        : null;

      const baseItem = {
        alumnoId: alumno.id,
        nombreCompleto: alumno.nombreCompleto,
        dni: alumno.dni,
        telefono: alumno.telefono,
        cuotaId: cuota?.id || null,
        comprobanteId: comp?.id || null,
        archivoUrl: archivoUrlResuelto,
        metodoPago: comp?.metodoPago || null,
        bancoOrigen: comp?.bancoOrigen || mov?.bancoOrigen || null,
        telefonoPagador: comp?.telefonoPagador || null,
        documentoPagador: comp?.documentoPagador || null,
        aprobadoManualmente: Boolean(comp?.aprobadoManualmente),
        observaciones: comp?.observaciones || null,
        monto,
        moneda: dojo.moneda,
        montoLocalCalculado: conversion.montoLocalCalculado,
        tasaAplicada: conversion.tasaAplicada,
        estadoCuota: cuota?.estado || 'PENDIENTE',
        estadoVerificacion: estadoVerif,
        referenciaBancaria: referencia,
        fechaPago: cuota?.fechaPago || null,
        verificadoEn: cuota?.verificadoEn || comp?.verificadoEn || null,
        motivoRechazo: cuota?.motivoRechazo || comp?.motivoRechazo || null,
        whatsappChatDirectoUrl: construirWhatsappChatDirectoUrl(alumno.telefono),
      };

      // Bloque 1: Alertas anti-fraude o reportes pendientes de confirmación manual/híbrida
      const esReportePorConfirmar = Boolean(
        comp && cuota?.estado !== 'PAGADA' && estadoVerif === 'EN_VERIFICACION'
      );
      if (
        cuota?.estado !== 'PAGADA' &&
        (esReportePorConfirmar ||
          ['ALERTA_NO_ENCONTRADO', 'ALERTA_DUPLICADO', 'ALERTA_MONTO_DIFERENTE'].includes(
            estadoVerif
          ))
      ) {
        const aviso = alertaPagoNoVerificado({
          dojo,
          alumno,
          cuota: { ...cuota, mes, anio, referenciaBancaria: referencia },
          motivoRechazo: baseItem.motivoRechazo,
        });
        alertas.push({
          ...baseItem,
          whatsappAvisoErrorUrl: aviso.url,
          whatsappLink: aviso.url,
        });
        continue;
      }

      // Bloque 3: Confirmados (PAGADA o VERIFICADO)
      if (cuota?.estado === 'PAGADA' || estadoVerif === 'VERIFICADO') {
        const confirm = pagoVerificado({
          dojo,
          alumno,
          cuota: { ...cuota, mes, anio, montoEsperado: monto },
        });
        confirmados.push({
          ...baseItem,
          bancoOrigen: mov?.bancoOrigen || null,
          whatsappConfirmacionUrl: confirm.url,
        });
        continue;
      }

      // Bloque 2: Por cobrar (VENCIDA, PENDIENTE o EN_REVISION esperando banco)
      const recordatorio = recordatorioCobro({
        dojo,
        alumno,
        cuota: { ...(cuota || {}), mes, anio, montoEsperado: monto },
      });
      porCobrar.push({
        ...baseItem,
        esVencido: cuota?.estado === 'VENCIDA',
        whatsappLink: recordatorio.url,
        whatsappMensaje: recordatorio.texto,
      });
    }

    // Ordenar porCobrar dejando primero los vencidos
    porCobrar.sort((a, b) => Number(b.esVencido) - Number(a.esVencido));

    return res.json({
      ok: true,
      periodo: { mes, anio },
      totales: {
        alertas: alertas.length,
        porCobrar: porCobrar.length,
        confirmados: confirmados.length,
      },
      alertas,
      porCobrar,
      confirmados,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/dojos/:slugDojo/pagos/:id/rechazar
 * Marca un pago (por comprobanteId o cuotaId) como RECHAZADO, guarda motivoRechazo
 * y devuelve los enlaces listos de WhatsApp para avisar al alumno.
 */
export async function rechazarPagoDojo(req, res, next) {
  try {
    const { dojo } = req;
    const { id } = req.params;
    const motivoLimpio =
      String(req.body?.motivoRechazo || req.body?.motivo || '').trim() ||
      'El pago reportado no coincide con los ingresos acreditados en nuestra cuenta bancaria.';

    let comprobante = await prisma.comprobanteAlumno.findFirst({
      where: { id, dojoId: dojo.id },
      include: { alumno: true, cuota: true },
    });

    let cuota = comprobante?.cuota || null;
    let alumno = comprobante?.alumno || null;

    if (!comprobante) {
      cuota = await prisma.cuota.findFirst({
        where: { id, dojoId: dojo.id },
        include: {
          alumno: true,
          comprobantes: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      });
      if (!cuota) {
        return res.status(404).json({
          ok: false,
          error: 'No se encontró el pago o cuota especificado en este dojo.',
        });
      }
      alumno = cuota.alumno;
      comprobante = cuota.comprobantes?.[0] || null;
    }

    const ahora = new Date();
    const diaVenc = alumno?.diaVencimientoPersonal ?? dojo.diaVencimientoDefault ?? 10;
    const esVencida =
      cuota.anio < ahora.getFullYear() ||
      (cuota.anio === ahora.getFullYear() && cuota.mes < ahora.getMonth() + 1) ||
      (cuota.anio === ahora.getFullYear() &&
        cuota.mes === ahora.getMonth() + 1 &&
        ahora.getDate() > diaVenc);

    await prisma.$transaction(async (tx) => {
      if (comprobante) {
        await tx.comprobanteAlumno.update({
          where: { id: comprobante.id },
          data: {
            estadoValidacion: 'DISCREPANCIA',
            estadoVerificacion: 'RECHAZADO',
            motivoRechazo: motivoLimpio,
          },
        });
      }

      await tx.cuota.update({
        where: { id: cuota.id },
        data: {
          estado: esVencida ? 'VENCIDA' : 'PENDIENTE',
          estadoVerificacion: 'RECHAZADO',
          motivoRechazo: motivoLimpio,
          fechaPago: null,
          verificadoEn: null,
        },
      });
    });

    const referencia =
      comprobante?.referenciaBancaria ||
      cuota.referenciaBancaria ||
      comprobante?.numeroOperacionDetectado ||
      null;

    const aviso = alertaPagoNoVerificado({
      dojo,
      alumno,
      cuota: { ...cuota, referenciaBancaria: referencia },
      motivoRechazo: motivoLimpio,
    });

    return res.json({
      ok: true,
      mensaje: `Pago rechazado correctamente. Ya podés avisarle a ${alumno.nombreCompleto} por WhatsApp.`,
      pagoId: comprobante?.id || cuota.id,
      cuotaId: cuota.id,
      estadoVerificacion: 'RECHAZADO',
      motivoRechazo: motivoLimpio,
      whatsappAvisoErrorUrl: aviso.url,
      whatsappChatDirectoUrl: construirWhatsappChatDirectoUrl(alumno?.telefono),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/dojos/:slugDojo/pagos/:pagoId/aprobar
 * Permite al dueño del dojo aprobar manualmente en 1 clic un pago reportado
 * (ej. Pago Móvil o transferencia sin correo bancario) marcando la cuota como PAGADA.
 */
export async function aprobarPagoDojo(req, res, next) {
  try {
    const { dojo } = req;
    const pagoId = req.params.pagoId || req.params.id;
    const observacionLimpia =
      String(req.body?.observaciones || req.body?.observacion || '').trim() ||
      'Aprobado manualmente por el administrador del dojo.';

    let comprobante = await prisma.comprobanteAlumno.findFirst({
      where: { id: String(pagoId), dojoId: dojo.id },
      include: { alumno: true, cuota: true },
    });

    let cuota = comprobante?.cuota || null;
    let alumno = comprobante?.alumno || null;

    if (!comprobante) {
      cuota = await prisma.cuota.findFirst({
        where: { id: String(pagoId), dojoId: dojo.id },
        include: {
          alumno: true,
          comprobantes: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      });
      if (!cuota) {
        return res.status(404).json({
          ok: false,
          error: 'No se encontró el pago o cuota especificado en este dojo.',
        });
      }
      alumno = cuota.alumno;
      comprobante = cuota.comprobantes?.[0] || null;
    }

    if (cuota.estado === 'PAGADA') {
      return res.json({
        ok: true,
        mensaje: `La cuota de ${alumno.nombreCompleto} ya se encontraba confirmada como pagada.`,
        pagoId: comprobante?.id || cuota.id,
        cuotaId: cuota.id,
        estadoCuota: 'PAGADA',
        estadoVerificacion: 'VERIFICADO',
      });
    }

    const ahora = new Date();
    const referencia =
      comprobante?.referenciaBancaria ||
      comprobante?.numeroOperacionDetectado ||
      cuota.referenciaBancaria ||
      null;

    const { cuotaActualizada, comprobanteActualizado } = await prisma.$transaction(async (tx) => {
      let compAct = null;
      if (comprobante) {
        compAct = await tx.comprobanteAlumno.update({
          where: { id: comprobante.id },
          data: {
            estadoValidacion: 'CONCILIADO_AUTO',
            estadoVerificacion: 'VERIFICADO',
            verificadoEn: ahora,
            aprobadoManualmente: true,
            observaciones: observacionLimpia,
            motivoRechazo: null,
          },
        });
      }

      const cuoAct = await tx.cuota.update({
        where: { id: cuota.id },
        data: {
          estado: 'PAGADA',
          estadoVerificacion: 'VERIFICADO',
          fechaPago: ahora,
          verificadoEn: ahora,
          referenciaBancaria: referencia,
          motivoRechazo: null,
        },
      });

      return { cuotaActualizada: cuoAct, comprobanteActualizado: compAct };
    });

    const confirm = pagoVerificado({
      dojo,
      alumno,
      cuota: { ...cuotaActualizada, montoEsperado: Number(cuotaActualizada.montoEsperado) },
    });

    return res.json({
      ok: true,
      mensaje: `¡Pago confirmado! ${alumno.nombreCompleto} ya figura al día.`,
      pagoId: comprobanteActualizado?.id || cuotaActualizada.id,
      cuotaId: cuotaActualizada.id,
      estadoCuota: cuotaActualizada.estado,
      estadoVerificacion: cuotaActualizada.estadoVerificacion,
      aprobadoManualmente: true,
      observaciones: observacionLimpia,
      whatsappConfirmacionUrl: confirm.url,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/dojos/:slugDojo/configuracion/probar-conexion
 * Diagnostica en lenguaje humano si el dojo tiene todo listo para cobrar y verificar pagos:
 * país, datos bancarios, WhatsApp y correo de alertas bancarias.
 */
export async function probarConexionConfiguracionDojo(req, res, next) {
  try {
    const { dojo } = req;
    const pais = String(dojo.pais || '').toUpperCase();
    const checks = [];

    // 1. Nombre, enlace público y país
    const paisValido = pais === 'AR' || pais === 'VE';
    const nombreValido = Boolean(dojo.nombre?.trim() && dojo.nombre.trim().length >= 2);
    const slugValido = Boolean(dojo.slug?.trim() && dojo.slug.trim().length >= 2);
    checks.push({
      id: 'pais',
      titulo: 'Nombre, enlace público y país',
      ok: paisValido && nombreValido && slugValido,
      obligatorio: true,
      mensaje:
        paisValido && nombreValido && slugValido
          ? `${dojo.nombre} (/pagar/${dojo.slug}) en modo ${pais === 'AR' ? 'Argentina (ARS)' : `Venezuela (${dojo.moneda})`}.`
          : 'Falta definir el nombre real de tu dojo, su enlace público o el país.',
    });

    // 2. Datos bancarios para cobrar
    let datosBancariosOk = false;
    let mensajeBanco = '';
    if (pais === 'AR') {
      datosBancariosOk = Boolean(
        dojo.bancoPrincipal?.trim() && (dojo.aliasCbu?.trim() || dojo.cbuCvu?.trim())
      );
      mensajeBanco = datosBancariosOk
        ? `Datos listos: ${dojo.bancoPrincipal} (${dojo.aliasCbu || dojo.cbuCvu}).`
        : 'Falta completar tu Alias o CBU/CVU para que tus alumnos sepan dónde transferirte.';
    } else {
      let tienePm = Boolean(dojo.pagoMovilTelefono?.trim() && dojo.pagoMovilCedula?.trim());
      if (!tienePm && dojo.datosPagoMovil) {
        try {
          const pm = JSON.parse(dojo.datosPagoMovil);
          tienePm = Boolean(pm?.telefono && pm?.cedulaRif);
        } catch {
          tienePm = dojo.datosPagoMovil.trim().length >= 8;
        }
      }
      datosBancariosOk = Boolean(tienePm || dojo.aliasCbu?.trim().length >= 6);
      mensajeBanco = datosBancariosOk
        ? `Datos de Pago Móvil / cobro listos en ${dojo.bancoPrincipal || 'tu banco'}.`
        : 'Falta cargar tu teléfono y cédula de Pago Móvil para mostrarlos a tus alumnos.';
    }
    checks.push({
      id: 'datosBancarios',
      titulo: 'Método de pago principal',
      ok: datosBancariosOk,
      obligatorio: true,
      mensaje: mensajeBanco,
    });

    // 3. WhatsApp del dojo (Opcional)
    const telDigitos = String(dojo.telefonoWhatsapp || '').replace(/\D/g, '');
    const whatsappOk = telDigitos.length >= 8;
    checks.push({
      id: 'whatsapp',
      titulo: 'WhatsApp del dojo (Opcional)',
      ok: whatsappOk,
      obligatorio: false,
      mensaje: whatsappOk
        ? `Número de WhatsApp conectado (${dojo.telefonoWhatsapp}).`
        : 'Opcional: puedes agregarlo después para recibir avisos directos de tus alumnos.',
    });

    // 4. Correo de alertas bancarias (Gmail OAuth obligatorio para automatización)
    const gmailOAuthConectado = Boolean(dojo.gmailConectado && dojo.gmailEmail);
    const imapPropioConfigurado = Boolean(dojo.imapUser && dojo.imapPassEncrypted);
    const imapMaestroConfigurado = Boolean(
      (process.env.IMAP_USER || '').trim() && (process.env.IMAP_PASS || '').trim()
    );
    let correoOk = false;
    let mensajeCorreo = '';

    if (gmailOAuthConectado) {
      correoOk = true;
      mensajeCorreo = `Cuenta de Google conectada (${dojo.gmailEmail}). TatamiPay lee tus avisos bancarios automáticamente cada 2 minutos.`;
    } else if (imapPropioConfigurado) {
      const probarEnVivo = req.body?.verificarImapEnVivo !== false;
      if (probarEnVivo) {
        try {
          const passReal = decryptSecret(dojo.imapPassEncrypted);
          await probarConexionImap({
            host: dojo.imapHost || 'imap.gmail.com',
            port: dojo.imapPort || 993,
            user: dojo.imapUser,
            pass: passReal,
          });
          correoOk = true;
          mensajeCorreo = `Conexión verificada con tu correo ${dojo.imapUser}. TatamiPay ya lee tus avisos bancarios automáticamente.`;
        } catch {
          correoOk = false;
          mensajeCorreo = `No pudimos iniciar sesión en ${dojo.imapUser}. Revisa que la Contraseña de Aplicación de 16 letras sea correcta.`;
        }
      } else {
        correoOk = true;
        mensajeCorreo = `Correo propio configurado (${dojo.imapUser}).`;
      }
    } else if (imapMaestroConfigurado && dojo.emailReceptor) {
      correoOk = true;
      mensajeCorreo = `Buzón automático activo para ${dojo.emailReceptor}. Recuerda reenviar allí los avisos de tu banco.`;
    } else {
      correoOk = false;
      mensajeCorreo =
        'Conecta tu cuenta de Gmail en el Paso 3 para activar la verificación automática de pagos.';
    }

    checks.push({
      id: 'correoBanco',
      titulo: 'Conexión de Gmail (verificación automática)',
      ok: correoOk,
      obligatorio: true,
      mensaje: mensajeCorreo,
    });

    const checksObligatorios = checks.filter((c) => c.obligatorio !== false);
    const listoParaOperar = checksObligatorios.every((c) => c.ok);
    const pendientes = checksObligatorios.filter((c) => !c.ok);

    if (listoParaOperar && !dojo.onboardingCompletado) {
      await prisma.dojo.update({
        where: { id: dojo.id },
        data: { onboardingCompletado: true },
      });
    }

    return res.json({
      ok: true,
      listoParaOperar,
      resumenHumano: listoParaOperar
        ? '¡Todo listo! Tu dojo está conectado para cobrar, enviar avisos por WhatsApp y verificar pagos automáticamente.'
        : `Falta completar ${pendientes.length} paso${pendientes.length > 1 ? 's' : ''}: ${pendientes
            .map((p) => p.titulo)
            .join(', ')}.`,
      checks,
    });
  } catch (error) {
    return next(error);
  }
}

async function resolverDojoIdDesdeRequest(req) {
  if (req.usuario?.rol === 'ADMIN_DOJO' && req.usuario?.dojoId) {
    return req.usuario.dojoId;
  }
  const dojoIdParam = req.query?.dojoId || req.body?.dojoId;
  if (dojoIdParam) return String(dojoIdParam);

  const slugParam = req.query?.slugDojo || req.body?.slugDojo;
  if (slugParam) {
    const dojo = await prisma.dojo.findUnique({ where: { slug: String(slugParam) } });
    if (dojo) return dojo.id;
  }
  return null;
}

/**
 * GET /api/dojos/gmail/auth-url
 * Genera la URL de autorización de Google OAuth 2.0 para el dojo autenticado.
 */
export async function obtenerGmailAuthUrl(req, res, next) {
  try {
    const dojoId = await resolverDojoIdDesdeRequest(req);
    if (!dojoId) {
      return res.status(400).json({
        ok: false,
        error: 'No se pudo identificar el dojo para conectar Google.',
      });
    }
    const url = generarUrlAutorizacion(dojoId);
    return res.json({ ok: true, url });
  } catch (error) {
    return res.status(400).json({ ok: false, error: error.message });
  }
}

/**
 * GET /api/dojos/gmail/callback
 * Callback público de Google OAuth 2.0 (valida `state` firmado) y redirige al frontend.
 */
export async function callbackGmailOAuth(req, res) {
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const { code, state, error } = req.query || {};

  if (error || !code || !state) {
    return res.redirect(`${frontendUrl}/admin?tab=configuracion&gmail=error`);
  }

  try {
    await procesarCallback(String(code), String(state));
    return res.redirect(`${frontendUrl}/admin?tab=configuracion&gmail=ok`);
  } catch (err) {
    console.warn('⚠️  [Gmail OAuth Callback] Error:', err.message);
    if (err?.code === 'MISSING_GMAIL_SCOPE') {
      return res.redirect(`${frontendUrl}/admin?tab=configuracion&gmail=sin_permiso`);
    }
    return res.redirect(`${frontendUrl}/admin?tab=configuracion&gmail=error`);
  }
}

/**
 * POST /api/dojos/gmail/desconectar
 * Desconecta la cuenta de Google del dojo autenticado.
 */
export async function desconectarGmailDojo(req, res, next) {
  try {
    const dojoId = await resolverDojoIdDesdeRequest(req);
    if (!dojoId) {
      return res.status(400).json({ ok: false, error: 'No se pudo identificar el dojo.' });
    }
    await desconectarGmail(dojoId);
    return res.json({
      ok: true,
      mensaje: 'Cuenta de Google desconectada correctamente.',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/dojos/gmail/sincronizar-ahora
 * Dispara una lectura inmediata de correos bancarios por Gmail API para el dojo autenticado.
 */
export async function sincronizarGmailAhoraDojo(req, res, next) {
  try {
    const dojoId = await resolverDojoIdDesdeRequest(req);
    if (!dojoId) {
      return res.status(400).json({ ok: false, error: 'No se pudo identificar el dojo.' });
    }
    const resultado = await sincronizarCorreosGmail(dojoId);
    return res.json({
      ok: true,
      mensaje:
        resultado.correosProcesados > 0
          ? `Se procesaron ${resultado.correosProcesados} correo(s) bancario(s) nuevo(s).`
          : 'No se encontraron correos bancarios nuevos por el momento.',
      ...resultado,
    });
  } catch (error) {
    return next(error);
  }
}
