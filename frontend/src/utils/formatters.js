export const PRESETS_PAIS = {
  VE: {
    codigo: 'VE',
    nombre: 'Venezuela',
    bandera: '🇻🇪',
    monedaDefault: 'USD',
    identificadorFiscalLabel: 'Cédula / RIF',
    documentoCorto: 'Cédula',
    datosTransferenciaLabel: 'Pago Móvil / Cuenta / Zelle',
    placeholderTransferencia:
      'Ej: Pago Móvil 0414-1234567 · V-12345678 · Banesco (o correo Zelle)',
    placeholderCbuExtra: 'Nro. de Cuenta (20 dígitos) o dato adicional opcional',
    placeholderBanco: 'Ej: Banesco / Mercantil / Pago Móvil / Zelle',
    placeholderTelefono: '+58 414 123-4567',
    placeholderDocumento: 'Ej: V-18456789 o 18456789',
    placeholderPagadorAlt: 'Ej: María Rodríguez o V-10456789 (Enter para agregar)',
  },
  AR: {
    codigo: 'AR',
    nombre: 'Argentina',
    bandera: '🇦🇷',
    monedaDefault: 'ARS',
    identificadorFiscalLabel: 'DNI / CUIT',
    documentoCorto: 'DNI',
    datosTransferenciaLabel: 'Alias / CBU / CVU',
    placeholderTransferencia: 'EJ: MI.DOJO.MP',
    placeholderCbuExtra: 'CBU o CVU (22 dígitos, opcional)',
    placeholderBanco: 'Ej: Mercado Pago / Banco Galicia',
    placeholderTelefono: '+54 9 11 1234-5678',
    placeholderDocumento: 'Ej: 38452910',
    placeholderPagadorAlt: 'Ej: Marta Quiroga o 27-21458930-4 (Enter para agregar)',
  },
  UNIVERSAL: {
    codigo: 'UNIVERSAL',
    nombre: 'Universal / Internacional',
    bandera: '🌎',
    monedaDefault: 'USD',
    identificadorFiscalLabel: 'Documento / ID',
    documentoCorto: 'Documento',
    datosTransferenciaLabel: 'Cuenta Bancaria / Método de Pago',
    placeholderTransferencia: 'Ej: IBAN / Cuenta / Zelle / PayPal',
    placeholderCbuExtra: 'Código SWIFT / Routing / Cuenta secundaria (opcional)',
    placeholderBanco: 'Ej: Banco Principal / Zelle / Transferencia',
    placeholderTelefono: '+1 555 123-4567',
    placeholderDocumento: 'Ej: Documento o Pasaporte',
    placeholderPagadorAlt: 'Ej: Nombre del familiar o ID (Enter para agregar)',
  },
};

export const MONEDAS_SOPORTADAS = [
  { codigo: 'USD', etiqueta: 'USD — Dólares ($)' },
  { codigo: 'VES', etiqueta: 'VES — Bolívares (Bs.)' },
  { codigo: 'ARS', etiqueta: 'ARS — Pesos Argentinos ($)' },
  { codigo: 'EUR', etiqueta: 'EUR — Euros (€)' },
  { codigo: 'COP', etiqueta: 'COP — Pesos Colombianos ($)' },
  { codigo: 'MXN', etiqueta: 'MXN — Pesos Mexicanos ($)' },
  { codigo: 'CLP', etiqueta: 'CLP — Pesos Chilenos ($)' },
  { codigo: 'PEN', etiqueta: 'PEN — Soles Peruanos (S/)' },
];

export function obtenerPresetPais(pais = 'VE') {
  return PRESETS_PAIS[String(pais || 'VE').toUpperCase()] || PRESETS_PAIS.VE;
}

/**
 * Formatea un monto según la moneda y el país configurado en el dojo:
 * - VES -> "Bs. 1.500,00"
 * - USD -> "$ 30,00" (en VE/AR) o "$ 30.00" (en UNIVERSAL)
 * - ARS -> "$ 35.000,00"
 * - Cualquier otra moneda -> Intl.NumberFormat estándar
 */
export function formatCurrency(amount, moneda = 'USD', pais = 'VE') {
  const num = Number(amount ?? 0);
  const valorSeguro = Number.isFinite(num) ? num : 0;
  const codMoneda = String(moneda || 'USD').toUpperCase();
  const codPais = String(pais || 'VE').toUpperCase();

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

  if (codMoneda === 'USD') {
    const locale = codPais === 'UNIVERSAL' ? 'en-US' : 'es-VE';
    const numTexto = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(valorSeguro);
    return `$ ${numTexto}`.replace(/\u00a0/g, ' ');
  }

  try {
    return new Intl.NumberFormat('es-419', {
      style: 'currency',
      currency: codMoneda,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
      .format(valorSeguro)
      .replace(/\u00a0/g, ' ');
  } catch {
    return `${codMoneda} ${valorSeguro.toFixed(2)}`;
  }
}

// Alias compatible para componentes existentes
export function formatearARS(monto, moneda = 'USD', pais = 'VE') {
  return formatCurrency(monto, moneda, pais);
}

/**
 * Formatea un documento de identidad según su estructura:
 * - Cédula / RIF Venezolano ("V-18456789" -> "V-18.456.789" o "J-40123456-7")
 * - DNI numérico ("38452910" -> "38.452.910")
 * - Pasaporte / ID alfanumérico ("AB12345" -> "AB12345")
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

  const fechaTexto = d.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  if (!incluirHora) return fechaTexto;

  const horaTexto = d.toLocaleTimeString('es-ES', {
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
