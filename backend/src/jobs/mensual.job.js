import prisma from '../lib/prisma.js';

const INTERVALO_CRON_MS = 6 * 60 * 60 * 1000; // Cada 6 horas (100% gratis, sin servicios externos)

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

      // 2. Pasar cuotas PENDIENTE vencidas (de meses anteriores o cuyo día de vencimiento ya pasó) a VENCIDA
      for (const cuota of alumno.cuotas) {
        if (cuota.estado !== 'PENDIENTE') continue;

        const esMesAnterior =
          cuota.anio < anioActual || (cuota.anio === anioActual && cuota.mes < mesActual);
        const vencioEsteMes =
          cuota.anio === anioActual && cuota.mes === mesActual && diaActual > diaVencEfectivo;

        if (esMesAnterior || vencioEsteMes) {
          await prisma.cuota.update({
            where: { id: cuota.id },
            data: { estado: 'VENCIDA' },
          });
          cuotasMarcadasInsolventes += 1;
        }
      }
    }
  }

  return {
    fechaEjecucion: ahora.toISOString(),
    dojosRevisados: dojos.length,
    cuotasCreadas,
    cuotasMarcadasInsolventes,
  };
}

/**
 * Inicia el cron automático interno de cuotas mensuales e insolvencia.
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

  setTimeout(ejecutarSeguro, 4000);
  setInterval(ejecutarSeguro, INTERVALO_CRON_MS);
  console.log('🗓️  [Cron Mensual] Automatización de cuotas e insolvencia activada (cada 6 horas).');
}
