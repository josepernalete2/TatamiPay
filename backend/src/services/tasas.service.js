import prisma from '../lib/prisma.js';

const TIMEOUT_FETCH_MS = 6000;

const URLS_FUENTES = {
  VE_DOLARES: 'https://ve.dolarapi.com/v1/dolares',
  VE_EUROS: 'https://ve.dolarapi.com/v1/euros',
  AR_DOLARES: 'https://dolarapi.com/v1/dolares',
};

async function fetchJsonConTimeout(url, timeoutMs = TIMEOUT_FETCH_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} al consultar ${url}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function extraerValorNumerico(item) {
  if (!item || typeof item !== 'object') return null;
  const candidatos = [item.promedio, item.venta, item.compra, item.valor];
  for (const val of candidatos) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) {
      return Math.round(num * 10000) / 10000;
    }
  }
  return null;
}

function buscarPorFuenteONombre(lista, claves = []) {
  const arr = Array.isArray(lista) ? lista : lista ? [lista] : [];
  for (const item of arr) {
    const fuente = String(item?.fuente || item?.casa || item?.nombre || '').toLowerCase();
    if (claves.some((c) => fuente === c || fuente.includes(c))) {
      return item;
    }
  }
  return null;
}

function formatearTasa(row) {
  if (!row) return null;
  return {
    id: row.id,
    pais: row.pais,
    codigo: row.codigo,
    nombre: row.nombre,
    valor: Number(row.valor),
    monedaDestino: row.monedaDestino,
    fuente: row.fuente,
    actualizadoEn: row.actualizadoEn,
  };
}

/**
 * Consulta en paralelo las fuentes de Venezuela y Argentina con timeout de 6s y `Promise.allSettled`.
 * Si una fuente falla, las demás se guardan normalmente mediante `prisma.tasaCambio.upsert`.
 */
export async function sincronizarTasas() {
  const resultados = await Promise.allSettled([
    fetchJsonConTimeout(URLS_FUENTES.VE_DOLARES),
    fetchJsonConTimeout(URLS_FUENTES.VE_EUROS),
    fetchJsonConTimeout(URLS_FUENTES.AR_DOLARES),
  ]);

  const tasasAGuardar = [];
  const errores = [];

  // 1. Venezuela - Dólares (USD_BCV y USDT_VE)
  if (resultados[0].status === 'fulfilled') {
    const dataVeUsd = resultados[0].value;
    const oficial = buscarPorFuenteONombre(dataVeUsd, ['oficial', 'bcv']);
    const paralelo = buscarPorFuenteONombre(dataVeUsd, ['paralelo', 'usdt']);

    const valOficial = extraerValorNumerico(oficial);
    if (valOficial > 0) {
      tasasAGuardar.push({
        pais: 'VE',
        codigo: 'USD_BCV',
        nombre: 'Dólar BCV',
        valor: valOficial,
        monedaDestino: 'VES',
        fuente: 'dolarapi',
      });
    }

    const valParalelo = extraerValorNumerico(paralelo);
    if (valParalelo > 0) {
      tasasAGuardar.push({
        pais: 'VE',
        codigo: 'USDT_VE',
        nombre: 'USDT',
        valor: valParalelo,
        monedaDestino: 'VES',
        fuente: 'dolarapi',
      });
    }
  } else {
    errores.push({ fuente: 'VE_DOLARES', error: resultados[0].reason?.message || 'Error de red' });
  }

  // 2. Venezuela - Euros (EUR_BCV)
  if (resultados[1].status === 'fulfilled') {
    const dataVeEur = resultados[1].value;
    const eurOficial =
      buscarPorFuenteONombre(dataVeEur, ['oficial', 'bcv']) ||
      (Array.isArray(dataVeEur) ? dataVeEur[0] : dataVeEur);
    const valEur = extraerValorNumerico(eurOficial);
    if (valEur > 0) {
      tasasAGuardar.push({
        pais: 'VE',
        codigo: 'EUR_BCV',
        nombre: 'Euro BCV',
        valor: valEur,
        monedaDestino: 'VES',
        fuente: 'dolarapi',
      });
    }
  } else {
    errores.push({ fuente: 'VE_EUROS', error: resultados[1].reason?.message || 'Error de red' });
  }

  // 3. Argentina - Dólares (Oficial, Blue, MEP, Cripto/USDT)
  if (resultados[2].status === 'fulfilled') {
    const dataAr = resultados[2].value;
    const mapaAr = [
      { claves: ['oficial'], codigo: 'USD_OFICIAL_AR', nombre: 'Dólar Oficial' },
      { claves: ['blue'], codigo: 'USD_BLUE_AR', nombre: 'Dólar Blue' },
      { claves: ['bolsa', 'mep'], codigo: 'USD_MEP_AR', nombre: 'Dólar MEP' },
      { claves: ['cripto', 'usdt'], codigo: 'USDT_AR', nombre: 'USDT' },
    ];

    for (const def of mapaAr) {
      const encontrado = buscarPorFuenteONombre(dataAr, def.claves);
      const valor = extraerValorNumerico(encontrado);
      if (valor > 0) {
        tasasAGuardar.push({
          pais: 'AR',
          codigo: def.codigo,
          nombre: def.nombre,
          valor,
          monedaDestino: 'ARS',
          fuente: 'dolarapi',
        });
      }
    }
  } else {
    errores.push({ fuente: 'AR_DOLARES', error: resultados[2].reason?.message || 'Error de red' });
  }

  const guardadas = [];
  for (const tasa of tasasAGuardar) {
    const row = await prisma.tasaCambio.upsert({
      where: {
        pais_codigo: {
          pais: tasa.pais,
          codigo: tasa.codigo,
        },
      },
      update: {
        nombre: tasa.nombre,
        valor: tasa.valor,
        monedaDestino: tasa.monedaDestino,
        fuente: tasa.fuente,
      },
      create: tasa,
    });
    guardadas.push(formatearTasa(row));
  }

  return {
    ok: guardadas.length > 0,
    totalActualizadas: guardadas.length,
    tasas: guardadas,
    errores,
    sincronizadoEn: new Date().toISOString(),
  };
}

/**
 * Obtiene las tasas almacenadas en PostgreSQL (filtradas por país si se indica).
 * Si la tabla está vacía, dispara `sincronizarTasas()` automáticamente al vuelo.
 */
export async function obtenerTasasPorPais(pais) {
  const paisNorm = pais ? String(pais).trim().toUpperCase() : null;
  const where = paisNorm && ['VE', 'AR'].includes(paisNorm) ? { pais: paisNorm } : {};

  let filas = await prisma.tasaCambio.findMany({
    where,
    orderBy: [{ pais: 'asc' }, { codigo: 'asc' }],
  });

  if (filas.length === 0) {
    await sincronizarTasas();
    filas = await prisma.tasaCambio.findMany({
      where,
      orderBy: [{ pais: 'asc' }, { codigo: 'asc' }],
    });
  }

  const tasas = filas.map(formatearTasa);
  const ultimaActualizacion = tasas.reduce((max, t) => {
    const ts = t.actualizadoEn ? new Date(t.actualizadoEn).getTime() : 0;
    return ts > max ? ts : max;
  }, 0);

  return {
    tasas,
    ultimaActualizacion: ultimaActualizacion ? new Date(ultimaActualizacion).toISOString() : null,
  };
}

/**
 * Selecciona el código de tasa por defecto según país y moneda de origen.
 */
export function resolverCodigoTasaDefault(monedaOrigen = 'USD', pais = 'VE') {
  const mon = String(monedaOrigen || 'USD').toUpperCase();
  const p = String(pais || 'VE').toUpperCase() === 'AR' ? 'AR' : 'VE';

  if (p === 'VE') {
    if (mon === 'EUR') return 'EUR_BCV';
    if (mon === 'USDT') return 'USDT_VE';
    if (mon === 'USD') return 'USD_BCV';
    return null;
  }

  // Argentina
  if (mon === 'USDT') return 'USDT_AR';
  if (mon === 'USD') return 'USD_OFICIAL_AR';
  return null;
}

/**
 * Convierte un monto en USD/EUR/USDT a la moneda local (VES o ARS) usando las tasas de BD.
 */
export async function convertirMonto(monto, monedaOrigen, pais = 'VE', codigoTasa) {
  const montoNum = Number(monto);
  if (!Number.isFinite(montoNum) || montoNum <= 0) return null;

  const p = String(pais || 'VE').toUpperCase() === 'AR' ? 'AR' : 'VE';
  const mon = String(monedaOrigen || (p === 'AR' ? 'ARS' : 'USD')).toUpperCase();

  // Si ya está en la moneda local del país, no requiere conversión
  if ((p === 'VE' && mon === 'VES') || (p === 'AR' && mon === 'ARS')) {
    return {
      montoLocalCalculado: Math.round(montoNum * 100) / 100,
      monedaDestino: mon,
      tasaAplicada: null,
    };
  }

  const codigoBuscado = codigoTasa || resolverCodigoTasaDefault(mon, p);
  if (!codigoBuscado) return null;

  const { tasas } = await obtenerTasasPorPais(p);
  const tasa = tasas.find((t) => t.codigo === codigoBuscado) || null;
  if (!tasa || !(tasa.valor > 0)) return null;

  return {
    montoLocalCalculado: Math.round(montoNum * tasa.valor * 100) / 100,
    monedaDestino: tasa.monedaDestino,
    tasaAplicada: tasa,
  };
}

/**
 * Helper sincrónico (a partir de una lista ya cargada de `tasas` de un país) para evitar queries N+1
 * en listados del dashboard y portal del alumno.
 */
export function calcularConversionConTasas(monto, dojo, tasasPais = []) {
  const montoNum = Number(monto);
  if (!Number.isFinite(montoNum) || montoNum <= 0) {
    return { montoLocalCalculado: null, tasaAplicada: null };
  }

  const pais = String(dojo?.pais || 'VE').toUpperCase() === 'AR' ? 'AR' : 'VE';
  const moneda = String(dojo?.moneda || (pais === 'AR' ? 'ARS' : 'USD')).toUpperCase();

  if ((pais === 'VE' && moneda === 'VES') || (pais === 'AR' && moneda === 'ARS')) {
    return { montoLocalCalculado: null, tasaAplicada: null };
  }

  const codigoTasa = resolverCodigoTasaDefault(moneda, pais);
  const tasaAuto = codigoTasa ? tasasPais.find((t) => t.codigo === codigoTasa) : null;

  if (tasaAuto && tasaAuto.valor > 0) {
    return {
      montoLocalCalculado: Math.round(montoNum * tasaAuto.valor * 100) / 100,
      tasaAplicada: {
        codigo: tasaAuto.codigo,
        nombre: tasaAuto.nombre,
        valor: tasaAuto.valor,
        monedaDestino: tasaAuto.monedaDestino,
        fuente: tasaAuto.fuente,
        actualizadoEn: tasaAuto.actualizadoEn,
      },
    };
  }

  // Fallback a tasa manual del dojo si aún no existiera tasa automática en BD
  if (pais === 'VE' && moneda === 'USD' && Number(dojo?.tasaBcv) > 0) {
    const val = Number(dojo.tasaBcv);
    return {
      montoLocalCalculado: Math.round(montoNum * val * 100) / 100,
      tasaAplicada: {
        codigo: 'USD_BCV',
        nombre: 'Dólar BCV (manual)',
        valor: val,
        monedaDestino: 'VES',
        fuente: 'manual',
        actualizadoEn: null,
      },
    };
  }

  if (pais === 'VE' && moneda === 'EUR' && Number(dojo?.tasaEuro) > 0) {
    const val = Number(dojo.tasaEuro);
    return {
      montoLocalCalculado: Math.round(montoNum * val * 100) / 100,
      tasaAplicada: {
        codigo: 'EUR_BCV',
        nombre: 'Euro BCV (manual)',
        valor: val,
        monedaDestino: 'VES',
        fuente: 'manual',
        actualizadoEn: null,
      },
    };
  }

  return { montoLocalCalculado: null, tasaAplicada: null };
}
