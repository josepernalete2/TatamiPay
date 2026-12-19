import { REGIONAL_CONFIG, getRegionalConfig } from './regionalConfig.js';

export const PRESETS_PAIS = REGIONAL_CONFIG;
export const obtenerPresetPais = getRegionalConfig;

/**
 * Parseo seguro de montos en formato internacional o español (VE/AR).
 * Nunca interpreta un punto de miles como decimal:
 *  - "28.197,60" -> 28197.6
 *  - "28.197"    -> 28197
 *  - "939,92"    -> 939.92
 *  - "30"        -> 30
 */
export function parseMontoSeguro(valorRaw, { decimales = 2 } = {}) {
  const factor = 10 ** decimales;

  if (typeof valorRaw === 'number') {
    if (!Number.isFinite(valorRaw) || valorRaw <= 0) return null;
    return Math.round(valorRaw * factor) / factor;
  }

  if (valorRaw === null || valorRaw === undefined) return null;
  const texto = String(valorRaw).trim();
  if (!texto) return null;

  let limpio = texto
    .replace(
      /(?:Bs\.?\s*D?\.?|Bs\.?\s*S?\.?|VES|Bol[ií]vares|ARS|AR\$|USD|US\$|U\$S|EUR|€|\$|\s)/gi,
      ''
    )
    .replace(/[^0-9.,-]/g, '')
    .replace(/^[.,]+|[.,]+$/g, '')
    .trim();

  if (!limpio) return null;

  const tienePunto = limpio.includes('.');
  const tieneComa = limpio.includes(',');

  if (tienePunto && tieneComa) {
    const ultimaComa = limpio.lastIndexOf(',');
    const ultimoPunto = limpio.lastIndexOf('.');
    if (ultimaComa > ultimoPunto) {
      limpio = limpio.replace(/\./g, '').replace(',', '.');
    } else {
      limpio = limpio.replace(/,/g, '');
    }
  } else if (tieneComa) {
    const partes = limpio.split(',');
    if (partes.length === 2 && partes[1].length <= Math.max(2, decimales)) {
      limpio = `${partes[0]}.${partes[1]}`;
    } else {
      limpio = limpio.replace(/,/g, '');
    }
  } else if (tienePunto) {
    const partes = limpio.split('.');
    if (partes.length > 2) {
      limpio = limpio.replace(/\./g, '');
    } else if (partes.length === 2 && partes[1].length === 3 && partes[0] !== '0') {
      limpio = `${partes[0]}${partes[1]}`;
    }
  }

  const numero = Number.parseFloat(limpio);
  if (!Number.isFinite(numero) || numero <= 0) return null;

  return Math.round(numero * factor) / factor;
}

/**
 * Formatea un monto según la moneda y modalidad regional (`VE` o `AR`):
 * - VES -> "Bs. 1.500,00"
 * - USD -> "$ 30,00"
 * - EUR -> "€ 30,00"
 * - ARS -> "$ 35.000,00" (es-AR estricto)
 */
export function formatCurrency(amount, moneda = 'USD', pais = 'VE') {
  const num = Number(amount ?? 0);
  const valorSeguro = Number.isFinite(num) ? num : 0;
  const codPais = String(pais || 'VE').toUpperCase() === 'AR' ? 'AR' : 'VE';
  const codMoneda = String(moneda || (codPais === 'AR' ? 'ARS' : 'USD')).toUpperCase();

  if (codMoneda === 'VES') {
    const numTexto = new Intl.NumberFormat('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(valorSeguro);
    return `Bs. ${numTexto}`.replace(/\u00a0/g, ' ');
  }

  if (codMoneda === 'ARS') {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: 'ARS',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
      .format(valorSeguro)
      .replace(/\u00a0/g, ' ');
  }

  if (codMoneda === 'EUR') {
    const numTexto = new Intl.NumberFormat('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(valorSeguro);
    return `€ ${numTexto}`.replace(/\u00a0/g, ' ');
  }

  const numTexto = new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valorSeguro);
  return `$ ${numTexto}`.replace(/\u00a0/g, ' ');
}

export function formatearARS(monto, moneda = 'USD', pais = 'VE') {
  return formatCurrency(monto, moneda, pais);
}

/**
 * Formatea Cédula / RIF en Venezuela ("V-18456789" -> "V-18.456.789")
 * o DNI / CUIT en Argentina ("38452910" -> "38.452.910").
 */
export function formatearDocumento(doc) {
  if (!doc) return '—';
  const texto = String(doc).trim();
  if (!texto) return '—';

  const matchVe = texto.match(/^([VEJPG])-?(\d{5,9})(?:-?(\d))?$/i);
  if (matchVe) {
    const letra = matchVe[1].toUpperCase();
    const numFmt = Number(matchVe[2]).toLocaleString('es-VE');
    return matchVe[3] ? `${letra}-${numFmt}-${matchVe[3]}` : `${letra}-${numFmt}`;
  }

  if (/^\d{6,10}$/.test(texto)) {
    return Number(texto).toLocaleString('es-AR');
  }

  return texto;
}

export const formatearDNI = formatearDocumento;

export function formatearFechaAR(fecha, { incluirHora = true } = {}) {
  if (!fecha) return '—';
  const d = new Date(fecha);
  if (Number.isNaN(d.getTime())) return '—';

  const fechaTexto = d.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  if (!incluirHora) return fechaTexto;

  const horaTexto = d.toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return `${fechaTexto} · ${horaTexto}`;
}

const NOMBRES_MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export function formatearPeriodo(mes, anio) {
  if (!mes || !anio) return '';
  const nombre = NOMBRES_MESES[Number(mes) - 1] || `Mes ${mes}`;
  return `${nombre} ${anio}`;
}

export const ESTADOS_CUOTA_UI = {
  PAGADA: {
    label: 'Al día',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/25',
    dotClass: 'bg-emerald-500',
  },
  EN_REVISION: {
    label: 'En revisión',
    badgeClass: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/30',
    dotClass: 'bg-amber-500',
  },
  PENDIENTE: {
    label: 'Pendiente',
    badgeClass: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-500/20',
    dotClass: 'bg-slate-400',
  },
  VENCIDA: {
    label: 'Vencida',
    badgeClass: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/25',
    dotClass: 'bg-rose-500',
  },
};
