import prisma from '../lib/prisma.js';
import { sincronizarTasas } from '../services/tasas.service.js';
import {
  esGoogleOAuthConfigurado,
  sincronizarCorreosGmail,
} from '../services/gmailOAuth.service.js';

const INTERVALO_CRON_MS = 6 * 60 * 60 * 1000; // Cada 6 horas (100% gratis, sin servicios externos)
const INTERVALO_VERIFICACION_MS = 10 * 60 * 1000; // Cada 10 minutos (timeout de pagos EN_VERIFICACION)
const INTERVALO_TASAS_MS = 30 * 60 * 1000; // Cada 30 minutos (tasas VE y AR automáticas)
const INTERVALO_GMAIL_MS = 2 * 60 * 1000; // Cada 2 minutos (Gmail API OAuth)
const TIMEOUT_VERIFICACION_MINUTOS = 30;

/**
 * 1. Genera automáticamente las cuotas del mes en curso para todos los alumnos activos
 *    que aún no tengan su cuota creada.
 * 2. Marca automáticamente como `VENCIDA` (Insolvente) toda cuota `PENDIENTE` cuyo día
 *    de vencimiento ya pasó (o pertenece a un mes/año anterior).
 *
 * @param {string} [dojoIdFiltro] Si se indica, corre solo para ese dojo; si no, para todos los dojos activos.
 */
export async function sincronizarCuotasMensuales(dojoIdFiltro) {
  const ahora = new Date();
  const mesActual = ahora.getMonth() + 1;
  const anioActual = ahora.getFullYear();
  const diaActual = ahora.getDate();

  const dojos = await prisma.dojo.findMany({
    where: {
      activo: true,
      ...(dojoIdFiltro ? { id: dojoIdFiltro } : {}),
    },
    include: {
      alumnos: {
        where: { activo: true },
        include: {
          cuotas: {
            where: {
              OR: [
                { mes: mesActual, anio: anioActual },
                { estado: 'PENDIENTE' },
              ],
            },
          },
        },
      },
    },
  });

  let cuotasCreadas = 0;
  let cuotasActualizadas = 0;
  let cuotasMarcadasInsolventes = 0;

  for (const dojo of dojos) {
    for (const alumno of dojo.alumnos) {
      const diaVencEfectivo = alumno.diaVencimientoPersonal ?? dojo.diaVencimientoDefault ?? 10;

      // 1. Verificar si ya existe la cuota del mes actual
      const existeMesActual = alumno.cuotas.some(
        (c) => c.mes === mesActual && c.anio === anioActual
      );

      if (!existeMesActual) {
        const estadoInicial = diaActual > diaVencEfectivo ? 'VENCIDA' : 'PENDIENTE';
        try {
          await prisma.cuota.create({
            data: {
              dojoId: dojo.id,
              alumnoId: alumno.id,
              mes: mesActual,
              anio: anioActual,
              montoEsperado: dojo.cuotaMensualBase,
              estado: estadoInicial,
            },
          });
          cuotasCreadas += 1;
          if (estadoInicial === 'VENCIDA') cuotasMarcadasInsolventes += 1;
        } catch (err) {
          // Ignorar colisión única concurrente P2002
          if (err?.code !== 'P2002') throw err;
        }
      }

      // 2. Pasar cuotas PENDIENTE vencidas a VENCIDA y sincronizar monto de cuotas PENDIENTE/VENCIDA del mes actual
      const montoBaseDojo = Number(dojo.cuotaMensualBase);

      for (const cuota of alumno.cuotas) {
        const esMesActual = cuota.anio === anioActual && cuota.mes === mesActual;
        const esPendienteOVencida = cuota.estado === 'PENDIENTE' || cuota.estado === 'VENCIDA';

        const esMesAnterior =
          cuota.anio < anioActual || (cuota.anio === anioActual && cuota.mes < mesActual);
        const vencioEsteMes = esMesActual && diaActual > diaVencEfectivo;
        const debeMarcarVencida = cuota.estado === 'PENDIENTE' && (esMesAnterior || vencioEsteMes);
        const debeSincronizarMonto =
          esMesActual &&
          esPendienteOVencida &&
          cuota.estadoVerificacion !== 'VERIFICADO' &&
          Number(cuota.montoEsperado) !== montoBaseDojo;

        if (debeMarcarVencida || debeSincronizarMonto) {
          await prisma.cuota.update({
            where: { id: cuota.id },
            data: {
              ...(debeMarcarVencida ? { estado: 'VENCIDA' } : {}),
              ...(debeSincronizarMonto ? { montoEsperado: dojo.cuotaMensualBase } : {}),
            },
          });
          if (debeMarcarVencida) cuotasMarcadasInsolventes += 1;
          if (debeSincronizarMonto) cuotasActualizadas += 1;
        }
      }
    }
  }

  return {
    fechaEjecucion: ahora.toISOString(),
    dojosRevisados: dojos.length,
    cuotasCreadas,
    cuotasActualizadas,
    cuotasMarcadasInsolventes,
  };
}

/**
 * Busca pagos en estado `EN_VERIFICACION` con más de 30 minutos de antigüedad sin match bancario
 * y los pasa automáticamente a `ALERTA_NO_ENCONTRADO` tanto en `ComprobanteAlumno` como en `Cuota`.
 */
export async function marcarPagosNoEncontradosPorTimeout({
  db = prisma,
  ahora = new Date(),
  timeoutMinutos = TIMEOUT_VERIFICACION_MINUTOS,
} = {}) {
  const fechaCorte = new Date(ahora.getTime() - timeoutMinutos * 60 * 1000);

  const comprobantesVencidos = await db.comprobanteAlumno.findMany({
    where: {
      estadoVerificacion: 'EN_VERIFICACION',
      createdAt: { lte: fechaCorte },
    },
    include: {
      cuota: {
        select: { id: true, estado: true },
      },
    },
  });

  const candidatos = comprobantesVencidos.filter((c) => c.cuota?.estado !== 'PAGADA');
  let pagosMarcadosAlerta = 0;

  for (const comp of candidatos) {
    await db.$transaction(async (tx) => {
      await tx.comprobanteAlumno.update({
        where: { id: comp.id },
        data: {
          estadoVerificacion: 'ALERTA_NO_ENCONTRADO',
        },
      });

      if (comp.cuotaId) {
        await tx.cuota.update({
          where: { id: comp.cuotaId },
          data: {
            estadoVerificacion: 'ALERTA_NO_ENCONTRADO',
          },
        });
      }
    });
    pagosMarcadosAlerta += 1;
  }

  return {
    fechaEjecucion: ahora.toISOString(),
    fechaCorte: fechaCorte.toISOString(),
    pagosEvaluados: comprobantesVencidos.length,
    pagosMarcadosAlerta,
  };
}

/**
 * Inicia el cron automático interno de cuotas mensuales e insolvencia,
 * más el cron ligero cada 10 minutos para timeout de pagos en verificación.
 */
export function iniciarCronMensual() {
  const ejecutarSeguro = async () => {
    try {
      const res = await sincronizarCuotasMensuales();
      if (res.cuotasCreadas > 0 || res.cuotasMarcadasInsolventes > 0) {
        console.log(
          `🗓️  [Cron Mensual] Dojos: ${res.dojosRevisados} | Cuotas nuevas: ${res.cuotasCreadas} | Marcadas insolventes: ${res.cuotasMarcadasInsolventes}`
        );
      }
    } catch (err) {
      console.error('⚠️  [Cron Mensual] Error al sincronizar cuotas:', err.message);
    }
  };

  const ejecutarTimeoutVerificacion = async () => {
    try {
      const res = await marcarPagosNoEncontradosPorTimeout();
      if (res.pagosMarcadosAlerta > 0) {
        console.log(
          `⏱️  [Cron Verificación] ${res.pagosMarcadosAlerta} pago(s) pasaron a ALERTA_NO_ENCONTRADO (>30 min sin ingreso bancario).`
        );
      }
    } catch (err) {
      console.error('⚠️  [Cron Verificación] Error en timeout de pagos:', err.message);
    }
  };

  const ejecutarSincronizacionTasas = async () => {
    try {
      const res = await sincronizarTasas();
      console.log(
        `💱 [Cron Tasas] ${res.totalActualizadas} tasa(s) actualizadas (VE/AR).${
          res.errores.length ? ` Errores parciales: ${res.errores.length}` : ''
        }`
      );
    } catch (err) {
      console.error('⚠️  [Cron Tasas] Error al sincronizar tasas:', err.message);
    }
  };

  const ejecutarSincronizacionGmail = async () => {
    try {
      const res = await sincronizarCorreosGmail();
      if (res.correosProcesados > 0 || res.cuotasConciliadas > 0) {
        console.log(
          `📧 [Cron Gmail] Dojos: ${res.dojosRevisados} | Correos nuevos: ${res.correosProcesados} | Cuotas conciliadas: ${res.cuotasConciliadas}`
        );
      }
    } catch (err) {
      console.error('⚠️  [Cron Gmail] Error en barrido Gmail API:', err.message);
    }
  };

  setTimeout(ejecutarSeguro, 4000).unref();
  setInterval(ejecutarSeguro, INTERVALO_CRON_MS).unref();

  setTimeout(ejecutarTimeoutVerificacion, 15000).unref();
  setInterval(ejecutarTimeoutVerificacion, INTERVALO_VERIFICACION_MS).unref();

  setInterval(ejecutarSincronizacionTasas, INTERVALO_TASAS_MS).unref();

  if (esGoogleOAuthConfigurado()) {
    setTimeout(ejecutarSincronizacionGmail, 20000).unref();
    setInterval(ejecutarSincronizacionGmail, INTERVALO_GMAIL_MS).unref();
  } else {
    console.log(
      'ℹ️  [Gmail OAuth] GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET no configurados aún en .env (sincronización Gmail API en pausa).'
    );
  }

  console.log(
    '🗓️  [Cron Mensual] Cuotas (6h), timeout pagos (10 min), tasas VE/AR (30 min) y Gmail API (2 min) activados.'
  );
}
