const arsFormatter = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formatea cualquier número al estándar monetario argentino estricto: "$ 35.000,00"
 * @param {number | string | null | undefined} monto
 * @returns {string}
 */
export function formatearARS(monto) {
  const num = Number(monto ?? 0);
  if (!Number.isFinite(num)) return arsFormatter.format(0);
  // Normalizar espacio de no separación (\u00a0) a espacio regular para consistencia visual
  return arsFormatter.format(num).replace(/\u00a0/g, ' ');
}

/**
 * Formatea un DNI argentino con puntos de miles: "38452910" -> "38.452.910"
 * @param {string | number} dni
 * @returns {string}
 */
export function formatearDNI(dni) {
  if (!dni) return '—';
  const limpio = String(dni).replace(/\D/g, '');
  if (!limpio) return String(dni);
  return Number(limpio).toLocaleString('es-AR');
}

/**
 * Formatea fecha corta argentina: "09/12/2026 19:45 hs"
 * @param {string | Date | null | undefined} fecha
 * @param {{ incluirHora?: boolean }} opciones
 * @returns {string}
 */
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

  return `${fechaTexto} · ${horaTexto} hs`;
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
