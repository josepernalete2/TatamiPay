import prisma from '../lib/prisma.js';
import {
  detectarBancoAR,
  detectarBancoVE,
  extraerCedulaRifVE,
  extraerCuitCuilAR,
  extraerTelefonoPagoMovilVE,
  limpiarTextoCorreo,
  parsearCorreoBancario,
  parsearMontoUniversal,
} from './parsers/index.js';
import { obtenerTasasPorPais } from './tasas.service.js';

const VENTANA_72_HORAS_MS = 72 * 60 * 60 * 1000;
export const TIMEOUT_VERIFICACION_MINUTOS = 30;

// Lock en memoria por dojoId para serializar ejecuciones simultáneas de conciliarPagos()
const locksConciliacionPorDojo = new Map();

const STOPWORDS_NOMBRES = new Set([
  'de',
  'del',
  'la',
  'las',
  'el',
  'los',
  'y',
  'sa',
  'srl',
  'sas',
  'ca',
  'inc',
  'llc',
  'cuit',
  'cuil',
  'dni',
  'rif',
  'cedula',
  'ci',
]);

// ============================================================================
// RE-EXPORTS COMPATIBLES CON LOS PARSERS MODULARES (AR / VE)
// ============================================================================
export {
  limpiarTextoCorreo,
  parsearMontoUniversal,
  extraerTelefonoPagoMovilVE,
  parsearCorreoBancario,
};
export const parsearMontoFormatoAR = parsearMontoUniversal;

export function detectarBancoUniversal(texto, metadata = {}) {
  const pais = String(metadata.pais || 'VE').toUpperCase();
  return pais === 'AR' ? detectarBancoAR(texto, metadata) : detectarBancoVE(texto, metadata);
}
export const detectarBancoOrigenAR = detectarBancoUniversal;

export function extraerDocumentoFiscalUniversal(texto, pais = 'VE') {
  if (String(pais).toUpperCase() === 'AR') {
    return extraerCuitCuilAR(texto) || extraerCedulaRifVE(texto);
  }
  return extraerCedulaRifVE(texto) || extraerCuitCuilAR(texto);
}
export { extraerCuitCuilAR };

export function parsearNotificacionBancariaUniversal(textoCorreo, configDojo = {}) {
  return parsearCorreoBancario(textoCorreo, configDojo);
}
export const parsearNotificacionBancariaAR = parsearNotificacionBancariaUniversal;

// ============================================================================
// NORMALIZACIÓN DE REFERENCIAS E IDENTIDAD
// ============================================================================
export function normalizarNumeroOperacion(idOp) {
  if (!idOp) return '';
  const limpio = String(idOp)
    .trim()
    .toUpperCase()
    .replace(/^#/, '')
    .replace(/[\s-]/g, '');

  if (/^\d+$/.test(limpio)) {
    return limpio.replace(/^0+/, '') || '0';
  }
  return limpio;
}

export function coincidenNumerosReferencia(idBanco, idAlumno) {
  const a = normalizarNumeroOperacion(idBanco);
  const b = normalizarNumeroOperacion(idAlumno);
  if (!a || !b) return false;
  if (a === b) return true;

  // En Pago Móvil (VE) el alumno suele informar los últimos 4 a 6 dígitos de una referencia de 8 a 12 dígitos
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) {
    const menor = a.length < b.length ? a : b;
    const mayor = a.length < b.length ? b : a;
    if (menor.length >= 4 && mayor.endsWith(menor)) {
      return true;
    }
  }

  return false;
}

export function normalizarTextoIdentidad(texto) {
  if (!texto) return '';
  return String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizarNombre(texto) {
  const normalizado = normalizarTextoIdentidad(texto);
  if (!normalizado) return [];
  return normalizado
    .split(' ')
    .filter((token) => token.length >= 2 && !STOPWORDS_NOMBRES.has(token) && !/^\d+$/.test(token));
}

function soloDigitos(valor) {
  if (!valor) return '';
  return String(valor).replace(/\D/g, '');
}

/**
 * Normaliza Cédula / RIF / DNI eliminando prefijos (V-, E-, J-, G-, P-), puntos, guiones,
 * espacios y ceros a la izquierda para que `V-31.388.348` coincida con `31388348`.
 */
export function normalizarDocumentoIdentidad(doc) {
  if (!doc) return '';
  const sinPrefijo = String(doc)
    .trim()
    .toUpperCase()
    .replace(/^[VEJPG][-\s.]?/, '')
    .replace(/[\s.-]/g, '');
  return sinPrefijo.replace(/\D/g, '').replace(/^0+/, '');
}

/**
 * Evalúa identidad en modalidad VE (Cédula/RIF, Teléfono Pago Móvil +58 / 04xx, Nombre)
 * y modalidad AR (DNI, CUIT/CUIL, Nombre) contra Alumno y sus Pagadores Alternativos.
 */
export function evaluarCoincidenciaIdentidad(movimiento, alumno) {
  const partesIdRemitente = String(movimiento.remitenteCuitCuil || '')
    .split(/[·|,]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const digitosDocAlumno = normalizarDocumentoIdentidad(alumno.dni);
  const digitosTelAlumno = soloDigitos(alumno.telefono).slice(-10);
  const titulares = Array.isArray(alumno.titularesAlternativos) ? alumno.titularesAlternativos : [];

  for (const parte of partesIdRemitente) {
    const rawDigitsRem = soloDigitos(parte);
    const digitosRemSinCero = normalizarDocumentoIdentidad(parte);

    // 1. Coincidencia directa por Cédula / RIF / DNI
    if (digitosRemSinCero.length >= 5 && digitosDocAlumno.length >= 5) {
      if (digitosRemSinCero === digitosDocAlumno) {
        return {
          coincide: true,
          puntaje: 100,
          motivo: `Documento del ordenante (${parte}) coincide con el alumno`,
        };
      }
    }

    // 2. Coincidencia por teléfono móvil de Pago Móvil contra teléfono del alumno
    if (rawDigitsRem.length >= 10 && digitosTelAlumno.length === 10) {
      if (rawDigitsRem.slice(-10) === digitosTelAlumno) {
        return {
          coincide: true,
          puntaje: 95,
          motivo: `Teléfono origen de Pago Móvil (${parte}) coincide con el teléfono del alumno`,
        };
      }
    }

    // 3. Coincidencia de DNI argentino (8 dígitos) embebido dentro de CUIT/CUIL (11 dígitos)
    if (rawDigitsRem.length === 11 && digitosDocAlumno.length >= 7) {
      const dniEnCuit = rawDigitsRem.slice(2, 10).replace(/^0+/, '');
      if (dniEnCuit && dniEnCuit === digitosDocAlumno) {
        return {
          coincide: true,
          puntaje: 100,
          motivo: `CUIT/CUIL remitente (${parte}) corresponde al DNI del alumno`,
        };
      }
    }

    // 4. Coincidencia contra Pagadores Alternativos (Cédula, RIF, CUIT o Teléfono Pago Móvil)
    if (digitosRemSinCero.length >= 5) {
      for (const titular of titulares) {
        const rawTitular = soloDigitos(titular);
        const digitosTitular = rawTitular.replace(/^0+/, '');
        if (!digitosTitular || digitosTitular.length < 5) continue;

        if (
          digitosTitular === digitosRemSinCero ||
          rawTitular === rawDigitsRem ||
          (rawDigitsRem.length >= 10 &&
            rawTitular.length >= 10 &&
            rawDigitsRem.slice(-10) === rawTitular.slice(-10))
        ) {
          return {
            coincide: true,
            puntaje: 100,
            motivo: `Identificación del remitente (${parte}) coincide con pagador alternativo (${titular})`,
          };
        }

        if (rawDigitsRem.length === 11 && digitosTitular.length >= 7 && digitosTitular.length <= 8) {
          const dniEnCuit = rawDigitsRem.slice(2, 10).replace(/^0+/, '');
          if (dniEnCuit === digitosTitular) {
            return {
              coincide: true,
              puntaje: 95,
              motivo: `DNI de pagador alternativo (${titular}) coincide con CUIT/CUIL remitente`,
            };
          }
        }
      }
    }
  }

  // 5. Coincidencia normalizada / parcial por tokens de nombre
  const tokensRemitente = tokenizarNombre(movimiento.remitenteNombre);
  const textoRemitenteNorm = tokensRemitente.join(' ');
  if (tokensRemitente.length === 0) {
    return { coincide: false, puntaje: 0, motivo: null };
  }

  const candidatosNombre = [
    { etiqueta: 'alumno titular', valor: alumno.nombreCompleto },
    ...titulares.map((t) => ({ etiqueta: 'pagador alternativo', valor: t })),
  ];

  let mejorMatch = { coincide: false, puntaje: 0, motivo: null };

  for (const candidato of candidatosNombre) {
    const tokensCandidato = tokenizarNombre(candidato.valor);
    if (tokensCandidato.length === 0) continue;

    const textoCandidatoNorm = tokensCandidato.join(' ');
    const interseccion = tokensCandidato.filter((tok) =>
      tokensRemitente.some((remTok) => remTok === tok || (tok.length >= 5 && remTok.startsWith(tok)))
    );

    const minTokens = Math.min(tokensCandidato.length, tokensRemitente.length);
    const maxTokens = Math.max(tokensCandidato.length, tokensRemitente.length);

    let coincideCandidato = false;
    let puntaje = 0;

    if (textoRemitenteNorm === textoCandidatoNorm) {
      coincideCandidato = true;
      puntaje = 95;
    } else if (interseccion.length >= 2) {
      coincideCandidato = true;
      puntaje = 75 + Math.round((interseccion.length / maxTokens) * 20);
    } else if (
      minTokens === 1 &&
      interseccion.length === 1 &&
      interseccion[0].length >= 5 &&
      (textoRemitenteNorm.includes(textoCandidatoNorm) ||
        textoCandidatoNorm.includes(textoRemitenteNorm))
    ) {
      coincideCandidato = true;
      puntaje = 65;
    }

    if (coincideCandidato && puntaje > mejorMatch.puntaje) {
      mejorMatch = {
        coincide: true,
        puntaje,
        motivo: `Coincidencia de identidad por ${candidato.etiqueta} ("${candidato.valor}")`,
      };
    }
  }

  return mejorMatch;
}

function diferenciaMonto(montoA, montoB) {
  const centavosA = Math.round(Number(montoA) * 100);
  const centavosB = Math.round(Number(montoB) * 100);
  return Math.abs(centavosA - centavosB) / 100;
}

function obtenerMontoEsperadoEnMonedaMovimiento(
  cuota,
  dojo,
  monedaMovimiento,
  toleranciaCustom,
  tasasPais = []
) {
  const baseCuota = Number(cuota.montoEsperado);
  const paisDojo = String(dojo?.pais || 'VE').toUpperCase() === 'AR' ? 'AR' : 'VE';
  const monedaDojo = dojo?.moneda || (paisDojo === 'AR' ? 'ARS' : 'USD');
  const monMov = monedaMovimiento || monedaDojo;

  if (monMov === monedaDojo) {
    const tolDefault = ['USD', 'EUR'].includes(monedaDojo) ? 0.5 : 1.0;
    return {
      montoEsperadoComparar: baseCuota,
      tolerancia: typeof toleranciaCustom === 'number' ? toleranciaCustom : tolDefault,
      esConversionBcv: false,
    };
  }

  // En Venezuela: cuota fijada en USD o EUR pero pagada en Bolívares (VES) por Pago Móvil / Banco.
  // Usa la tasa BCV automática vigente (TasaCambio) o el valor manual del dojo como respaldo.
  if (paisDojo === 'VE' && monMov === 'VES') {
    const tasaUsdAuto = tasasPais.find((t) => t.codigo === 'USD_BCV')?.valor ?? null;
    const tasaEurAuto = tasasPais.find((t) => t.codigo === 'EUR_BCV')?.valor ?? null;

    if (monedaDojo === 'USD') {
      const tasaEfectiva = Number(dojo?.tasaBcv) > 0 ? Number(dojo.tasaBcv) : Number(tasaUsdAuto);
      if (tasaEfectiva > 0) {
        return {
          montoEsperadoComparar: Math.round(baseCuota * tasaEfectiva * 100) / 100,
          tolerancia: typeof toleranciaCustom === 'number' ? toleranciaCustom : 2.5,
          esConversionBcv: true,
        };
      }
    }
    if (monedaDojo === 'EUR') {
      const tasaEfectiva = Number(dojo?.tasaEuro) > 0 ? Number(dojo.tasaEuro) : Number(tasaEurAuto);
      if (tasaEfectiva > 0) {
        return {
          montoEsperadoComparar: Math.round(baseCuota * tasaEfectiva * 100) / 100,
          tolerancia: typeof toleranciaCustom === 'number' ? toleranciaCustom : 2.5,
          esConversionBcv: true,
        };
      }
    }
  }

  return null;
}

// ============================================================================
// DETECCIÓN ANTI-FRAUDE DE REFERENCIA DUPLICADA
// ============================================================================
export async function buscarReferenciaVerificadaDuplicada(
  dojoId,
  referenciaRaw,
  { excluirComprobanteId = null, excluirCuotaId = null, db = prisma } = {}
) {
  const refNorm = normalizarNumeroOperacion(referenciaRaw);
  if (!refNorm || String(referenciaRaw || '').startsWith('AUTO-')) {
    return null;
  }

  const [comprobantesVerificados, cuotasVerificadas] = await Promise.all([
    db.comprobanteAlumno.findMany({
      where: {
        dojoId,
        estadoVerificacion: 'VERIFICADO',
        ...(excluirComprobanteId ? { NOT: { id: excluirComprobanteId } } : {}),
      },
      select: {
        id: true,
        cuotaId: true,
        alumnoId: true,
        referenciaBancaria: true,
        numeroOperacionDetectado: true,
      },
    }),
    db.cuota.findMany({
      where: {
        dojoId,
        estadoVerificacion: 'VERIFICADO',
        referenciaBancaria: { not: null },
        ...(excluirCuotaId ? { NOT: { id: excluirCuotaId } } : {}),
      },
      select: {
        id: true,
        alumnoId: true,
        referenciaBancaria: true,
      },
    }),
  ]);

  for (const comp of comprobantesVerificados) {
    const refExistente = comp.referenciaBancaria || comp.numeroOperacionDetectado;
    if (refExistente && coincidenNumerosReferencia(refExistente, referenciaRaw)) {
      return {
        origen: 'COMPROBANTE',
        comprobanteId: comp.id,
        cuotaId: comp.cuotaId,
        referenciaExistente: refExistente,
      };
    }
  }

  for (const cuota of cuotasVerificadas) {
    if (cuota.referenciaBancaria && coincidenNumerosReferencia(cuota.referenciaBancaria, referenciaRaw)) {
      return {
        origen: 'CUOTA',
        cuotaId: cuota.id,
        referenciaExistente: cuota.referenciaBancaria,
      };
    }
  }

  return null;
}

/**
 * Punto de entrada anti-fraude cuando un alumno reporta un pago:
 * 1. Verifica si la referencia bancaria ya fue usada en un pago VERIFICADO del mismo dojo -> ALERTA_DUPLICADO.
 * 2. Si no es duplicada, ejecuta conciliarPagos() contra los movimientos bancarios recibidos -> VERIFICADO o EN_VERIFICACION.
 */
export async function verificarReportePagoAlumno(dojoId, comprobanteId, opciones = {}) {
  const db = opciones.db || prisma;
  const ahora = opciones.fechaReferencia ? new Date(opciones.fechaReferencia) : new Date();

  const comprobante = await db.comprobanteAlumno.findUnique({
    where: { id: comprobanteId },
    include: { cuota: true, alumno: true },
  });

  if (!comprobante || comprobante.dojoId !== dojoId) {
    throw new Error('Comprobante de pago no encontrado para este dojo.');
  }

  const referencia = comprobante.referenciaBancaria || comprobante.numeroOperacionDetectado;

  // 1. Chequeo anti-fraude de referencia duplicada en pagos ya VERIFICADOS
  if (referencia) {
    const duplicado = await buscarReferenciaVerificadaDuplicada(dojoId, referencia, {
      excluirComprobanteId: comprobante.id,
      excluirCuotaId: comprobante.cuotaId,
      db,
    });

    if (duplicado) {
      const motivo = `Referencia bancaria "${referencia}" ya utilizada en otro pago verificado.`;

      await db.$transaction(async (tx) => {
        await tx.comprobanteAlumno.update({
          where: { id: comprobante.id },
          data: {
            referenciaBancaria: referencia,
            estadoValidacion: 'DISCREPANCIA',
            estadoVerificacion: 'ALERTA_DUPLICADO',
            motivoRechazo: motivo,
          },
        });

        await tx.cuota.update({
          where: { id: comprobante.cuotaId },
          data: {
            referenciaBancaria: referencia,
            estadoVerificacion: 'ALERTA_DUPLICADO',
            motivoRechazo: motivo,
          },
        });
      });

      return {
        estadoVerificacion: 'ALERTA_DUPLICADO',
        duplicado: true,
        motivo,
        conciliacion: {
          dojoId,
          movimientosEvaluados: 0,
          totalConciliados: 0,
          conciliaciones: [],
          discrepanciasDetectadas: [],
        },
      };
    }
  }

  // 2. Si no es duplicado, asegurar fechaLimiteReporte (30 min por defecto) e intentar cruce bancario inmediato
  const fechaLimite =
    comprobante.fechaLimiteReporte ||
    new Date(ahora.getTime() + TIMEOUT_VERIFICACION_MINUTOS * 60 * 1000);

  if (!comprobante.fechaLimiteReporte || (referencia && !comprobante.referenciaBancaria)) {
    await db.comprobanteAlumno.update({
      where: { id: comprobante.id },
      data: {
        referenciaBancaria: referencia || null,
        fechaLimiteReporte: fechaLimite,
        estadoVerificacion: 'EN_VERIFICACION',
      },
    });
  }

  const conciliacion = await conciliarPagos(dojoId, { ...opciones, db, fechaReferencia: ahora });

  const comprobanteActualizado = await db.comprobanteAlumno.findUnique({
    where: { id: comprobante.id },
  });

  return {
    estadoVerificacion: comprobanteActualizado?.estadoVerificacion || 'EN_VERIFICACION',
    duplicado: comprobanteActualizado?.estadoVerificacion === 'ALERTA_DUPLICADO',
    conciliadoAutomaticamente: comprobanteActualizado?.estadoVerificacion === 'VERIFICADO',
    conciliacion,
  };
}

// ============================================================================
// MOTOR PRINCIPAL DE CONCILIACIÓN (CRUCE CONTRA EN_VERIFICACION Y ALERTA_NO_ENCONTRADO)
// ============================================================================
export async function conciliarPagos(dojoId, opciones = {}) {
  const lockAnterior = locksConciliacionPorDojo.get(dojoId) || Promise.resolve();
  let liberarLock;
  const lockActual = new Promise((resolve) => {
    liberarLock = resolve;
  });
  const cadena = lockAnterior.then(() => lockActual);
  locksConciliacionPorDojo.set(dojoId, cadena);

  await lockAnterior;
  try {
    return await ejecutarConciliacionInterna(dojoId, opciones);
  } finally {
    liberarLock();
    if (locksConciliacionPorDojo.get(dojoId) === cadena) {
      locksConciliacionPorDojo.delete(dojoId);
    }
  }
}

async function ejecutarConciliacionInterna(dojoId, opciones = {}) {
  const db = opciones.db || prisma;
  const ahora = opciones.fechaReferencia ? new Date(opciones.fechaReferencia) : new Date();
  const toleranciaCustom = opciones.toleranciaMonto;

  const [dojo, movimientosPendientes, comprobantesPendientes, cuotasAbiertas] = await Promise.all([
    db.dojo.findUnique({ where: { id: dojoId } }),
    db.movimientoBancario.findMany({
      where: { dojoId, conciliado: false },
      orderBy: { fechaAcreditacion: 'asc' },
    }),
    db.comprobanteAlumno.findMany({
      where: {
        dojoId,
        estadoVerificacion: { in: ['EN_VERIFICACION', 'ALERTA_NO_ENCONTRADO'] },
      },
      include: {
        alumno: true,
        cuota: true,
      },
      orderBy: { createdAt: 'asc' },
    }),
    db.cuota.findMany({
      where: {
        dojoId,
        estado: { in: ['PENDIENTE', 'EN_REVISION', 'VENCIDA'] },
        estadoVerificacion: { notIn: ['ALERTA_DUPLICADO', 'RECHAZADO'] },
      },
      include: {
        alumno: true,
        comprobantes: {
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: [{ anio: 'asc' }, { mes: 'asc' }],
    }),
  ]);

  const monedaDojo = dojo?.moneda || (dojo?.pais === 'AR' ? 'ARS' : 'USD');

  // Cargar tasas automáticas BCV si es un dojo de Venezuela (o usar opciones.tasasPais en tests)
  let tasasPais = Array.isArray(opciones.tasasPais) ? opciones.tasasPais : [];
  if (tasasPais.length === 0 && dojo?.pais === 'VE' && db === prisma) {
    try {
      const resTasas = await obtenerTasasPorPais('VE');
      tasasPais = resTasas.tasas || [];
    } catch {
      tasasPais = [];
    }
  }

  const cuotasConciliadasIds = new Set();
  const comprobantesUsadosIds = new Set();
  const conciliacionesRealizadas = [];
  const discrepanciasDetectadas = [];

  for (const mov of movimientosPendientes) {
    const idOpMovNorm = normalizarNumeroOperacion(mov.numeroOperacion);
    const esIdAutogenerado = String(mov.numeroOperacion || '').startsWith('AUTO-');
    let matchSeleccionado = null;

    // =========================================================================
    // REGLA A: Referencia Bancaria + Monto (exacto o tolerancia) + Ventana de fecha
    // =========================================================================
    if (idOpMovNorm && !esIdAutogenerado) {
      // Si el pago con esta referencia ya fue aprobado manualmente (cuota PAGADA),
      // vincular el movimiento bancario sin duplicar ni generar alertas falsas.
      const yaAprobado = await buscarReferenciaVerificadaDuplicada(dojoId, mov.numeroOperacion, {
        db,
      });
      if (yaAprobado) {
        const cuotaYaPagadaId = yaAprobado.cuotaId || yaAprobado.id;
        await db.movimientoBancario.updateMany({
          where: { id: mov.id, conciliado: false },
          data: { conciliado: true, cuotaId: cuotaYaPagadaId },
        });
        continue;
      }

      for (const comp of comprobantesPendientes) {
        if (comprobantesUsadosIds.has(comp.id)) continue;
        if (!comp.cuota || cuotasConciliadasIds.has(comp.cuotaId)) continue;
        if (comp.cuota.estado === 'PAGADA') continue;

        const refComp = comp.referenciaBancaria || comp.numeroOperacionDetectado;
        if (!coincidenNumerosReferencia(mov.numeroOperacion, refComp)) {
          continue;
        }

        // Verificar ventana de fecha (72h entre reporte/fecha detectada y acreditación bancaria)
        const tsAcreditacion = new Date(mov.fechaAcreditacion).getTime();
        const tsRefComp = new Date(comp.fechaDetectada || comp.createdAt || ahora).getTime();
        const dentroVentana =
          Math.abs(tsAcreditacion - tsRefComp) <= VENTANA_72_HORAS_MS ||
          Math.abs(ahora.getTime() - tsAcreditacion) <= VENTANA_72_HORAS_MS;
        if (!dentroVentana) continue;

        // Defensa adicional contra referencia duplicada ya verificada en otro pago
        const duplicado = await buscarReferenciaVerificadaDuplicada(dojoId, refComp, {
          excluirComprobanteId: comp.id,
          excluirCuotaId: comp.cuotaId,
          db,
        });
        if (duplicado) {
          const motivo = `Referencia bancaria "${refComp}" ya utilizada en otro pago verificado.`;
          await db.$transaction(async (tx) => {
            await tx.comprobanteAlumno.update({
              where: { id: comp.id },
              data: {
                estadoValidacion: 'DISCREPANCIA',
                estadoVerificacion: 'ALERTA_DUPLICADO',
                motivoRechazo: motivo,
              },
            });
            await tx.cuota.update({
              where: { id: comp.cuotaId },
              data: {
                estadoVerificacion: 'ALERTA_DUPLICADO',
                motivoRechazo: motivo,
              },
            });
          });
          comprobantesUsadosIds.add(comp.id);
          continue;
        }

        const conv = obtenerMontoEsperadoEnMonedaMovimiento(
          comp.cuota,
          dojo,
          mov.moneda,
          toleranciaCustom,
          tasasPais
        );
        const diffConComprobante = diferenciaMonto(mov.monto, comp.montoDetectado);
        const diffConCuota = conv
          ? diferenciaMonto(mov.monto, conv.montoEsperadoComparar)
          : Infinity;
        const tol = conv?.tolerancia ?? 1.0;

        if (diffConCuota <= tol || (diffConComprobante <= tol && diffConCuota <= tol)) {
          matchSeleccionado = {
            regla: 'REGLA_A_ID_OPERACION',
            motivo: `Referencia coincidente (${mov.numeroOperacion})${
              conv?.esConversionBcv ? ' validada a tasa BCV' : ''
            }`,
            cuota: comp.cuota,
            alumno: comp.alumno,
            comprobante: comp,
          };
          break;
        } else {
          const motivoMonto = `El monto acreditado en el banco (${Number(mov.monto).toFixed(2)} ${
            mov.moneda || monedaDojo
          }) no coincide con el monto esperado de la cuota.`;

          await db.$transaction(async (tx) => {
            await tx.comprobanteAlumno.update({
              where: { id: comp.id },
              data: {
                estadoValidacion: 'DISCREPANCIA',
                estadoVerificacion: 'ALERTA_MONTO_DIFERENTE',
                motivoRechazo: motivoMonto,
              },
            });

            await tx.cuota.update({
              where: { id: comp.cuotaId },
              data: {
                estadoVerificacion: 'ALERTA_MONTO_DIFERENTE',
                motivoRechazo: motivoMonto,
              },
            });
          });

          comp.estadoValidacion = 'DISCREPANCIA';
          comp.estadoVerificacion = 'ALERTA_MONTO_DIFERENTE';
          comprobantesUsadosIds.add(comp.id);

          discrepanciasDetectadas.push({
            comprobanteId: comp.id,
            movimientoId: mov.id,
            alumnoNombre: comp.alumno.nombreCompleto,
            numeroOperacion: mov.numeroOperacion,
            montoBanco: Number(mov.monto),
            montoDeclarado: Number(comp.montoDetectado),
            montoCuotaEsperado: Number(comp.cuota.montoEsperado),
            estadoVerificacion: 'ALERTA_MONTO_DIFERENTE',
          });
        }
      }
    }

    // =========================================================================
    // REGLA B: Monto Exacto (o equivalente BCV) + Identidad en ventana de 72h
    // =========================================================================
    if (!matchSeleccionado) {
      const candidatosReglaB = [];

      for (const cuota of cuotasAbiertas) {
        if (cuotasConciliadasIds.has(cuota.id)) continue;
        if (!cuota.alumno?.activo) continue;

        const conv = obtenerMontoEsperadoEnMonedaMovimiento(
          cuota,
          dojo,
          mov.moneda,
          toleranciaCustom,
          tasasPais
        );
        if (!conv) continue;

        const diffMonto = diferenciaMonto(mov.monto, conv.montoEsperadoComparar);
        const cumpleMonto =
          conv.esConversionBcv || typeof toleranciaCustom === 'number'
            ? diffMonto <= conv.tolerancia
            : diffMonto === 0;
        if (!cumpleMonto) continue;

        const comprobanteAsociado =
          comprobantesPendientes.find(
            (c) => c.cuotaId === cuota.id && !comprobantesUsadosIds.has(c.id)
          ) || null;

        const titularesEnriquecidos = [
          ...(Array.isArray(cuota.alumno.titularesAlternativos)
            ? cuota.alumno.titularesAlternativos
            : []),
          ...(comprobanteAsociado?.telefonoPagador ? [comprobanteAsociado.telefonoPagador] : []),
          ...(comprobanteAsociado?.documentoPagador ? [comprobanteAsociado.documentoPagador] : []),
          ...(comprobanteAsociado?.remitenteDetectado ? [comprobanteAsociado.remitenteDetectado] : []),
        ];

        const evalIdentidad = evaluarCoincidenciaIdentidad(mov, {
          ...cuota.alumno,
          titularesAlternativos: titularesEnriquecidos,
        });
        if (!evalIdentidad.coincide) continue;

        const tsAcreditacion = new Date(mov.fechaAcreditacion).getTime();
        let dentroDe72Horas = false;

        if (comprobanteAsociado) {
          const tsRefComp = new Date(
            comprobanteAsociado.fechaDetectada || comprobanteAsociado.createdAt
          ).getTime();
          dentroDe72Horas =
            Math.abs(tsAcreditacion - tsRefComp) <= VENTANA_72_HORAS_MS ||
            Math.abs(ahora.getTime() - tsAcreditacion) <= VENTANA_72_HORAS_MS;
        } else {
          const tsCreacionCuota = new Date(cuota.createdAt).getTime();
          dentroDe72Horas =
            Math.abs(ahora.getTime() - tsAcreditacion) <= VENTANA_72_HORAS_MS ||
            Math.abs(tsAcreditacion - tsCreacionCuota) <= VENTANA_72_HORAS_MS;
        }

        if (!dentroDe72Horas) continue;

        const puntajeTotal = evalIdentidad.puntaje + (comprobanteAsociado ? 15 : 0);

        candidatosReglaB.push({
          puntajeTotal,
          motivo: evalIdentidad.motivo,
          esConversionBcv: conv.esConversionBcv,
          cuota,
          alumno: cuota.alumno,
          comprobante: comprobanteAsociado,
        });
      }

      if (candidatosReglaB.length > 0) {
        candidatosReglaB.sort((a, b) => b.puntajeTotal - a.puntajeTotal);
        const mejor = candidatosReglaB[0];
        const segundo = candidatosReglaB[1];

        const esAmbiguo =
          segundo &&
          segundo.puntajeTotal === mejor.puntajeTotal &&
          segundo.alumno.id !== mejor.alumno.id;

        if (!esAmbiguo) {
          matchSeleccionado = {
            regla: 'REGLA_B_MONTO_IDENTIDAD_72H',
            motivo: `${mejor.motivo} + monto ${
              mejor.esConversionBcv ? 'equivalente BCV ' : ''
            }(${Number(mov.monto).toFixed(2)} ${mov.moneda || monedaDojo})`,
            cuota: mejor.cuota,
            alumno: mejor.alumno,
            comprobante: mejor.comprobante,
          };
        }
      }
    }

    if (matchSeleccionado) {
      const { cuota, alumno, comprobante, regla, motivo } = matchSeleccionado;

      const asignado = await db.$transaction(async (tx) => {
        // Actualización condicional anti-carrera: solo concilia si sigue en conciliado: false
        const resMov = await tx.movimientoBancario.updateMany({
          where: { id: mov.id, conciliado: false },
          data: {
            conciliado: true,
            cuotaId: cuota.id,
          },
        });

        if (!resMov || resMov.count === 0) {
          return false;
        }

        await tx.cuota.update({
          where: { id: cuota.id },
          data: {
            estado: 'PAGADA',
            estadoVerificacion: 'VERIFICADO',
            referenciaBancaria: mov.numeroOperacion,
            verificadoEn: ahora,
            motivoRechazo: null,
            fechaPago: mov.fechaAcreditacion,
          },
        });

        if (comprobante) {
          await tx.comprobanteAlumno.update({
            where: { id: comprobante.id },
            data: {
              estadoValidacion: 'CONCILIADO_AUTO',
              estadoVerificacion: 'VERIFICADO',
              referenciaBancaria: mov.numeroOperacion,
              verificadoEn: ahora,
              motivoRechazo: null,
            },
          });
        } else {
          await tx.comprobanteAlumno.updateMany({
            where: {
              cuotaId: cuota.id,
              estadoVerificacion: { in: ['EN_VERIFICACION', 'ALERTA_NO_ENCONTRADO'] },
            },
            data: {
              estadoValidacion: 'CONCILIADO_AUTO',
              estadoVerificacion: 'VERIFICADO',
              referenciaBancaria: mov.numeroOperacion,
              verificadoEn: ahora,
              motivoRechazo: null,
            },
          });
        }

        return true;
      });

      if (!asignado) {
        continue;
      }

      cuotasConciliadasIds.add(cuota.id);
      if (comprobante) comprobantesUsadosIds.add(comprobante.id);

      conciliacionesRealizadas.push({
        regla,
        motivo,
        movimientoId: mov.id,
        numeroOperacion: mov.numeroOperacion,
        bancoOrigen: mov.bancoOrigen,
        moneda: mov.moneda || monedaDojo,
        monto: Number(mov.monto),
        cuotaId: cuota.id,
        periodo: `${String(cuota.mes).padStart(2, '0')}/${cuota.anio}`,
        alumnoId: alumno.id,
        alumnoNombre: alumno.nombreCompleto,
        comprobanteId: comprobante?.id ?? null,
        sinComprobantePrevio: !comprobante,
        estadoVerificacion: 'VERIFICADO',
        verificadoEn: ahora,
      });
    }
  }

  return {
    dojoId,
    moneda: monedaDojo,
    movimientosEvaluados: movimientosPendientes.length,
    totalConciliados: conciliacionesRealizadas.length,
    conciliaciones: conciliacionesRealizadas,
    discrepanciasDetectadas,
  };
}
