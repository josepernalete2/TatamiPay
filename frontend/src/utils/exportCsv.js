import {
  ESTADOS_CUOTA_UI,
  formatearARS,
  formatearDNI,
  formatearFechaAR,
  formatearPeriodo,
} from './formatters.js';

function escaparCeldaCsv(valor) {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  const limpio = texto.replace(/"/g, '""');
  return `"${limpio}"`;
}

/**
 * Descarga un archivo CSV con BOM UTF-8 (\uFEFF) y separador `;` para que Microsoft Excel
 * en Windows (configuración regional Argentina/Español) abra tildes y formato "$ 35.000,00" perfecto.
 */
export function descargarReporteCuotasCSV({ dojo, periodo, alumnos }) {
  const encabezados = [
    'Alumno',
    'DNI',
    'Telefono',
    'Email',
    'Titulares Alternativos',
    'Periodo',
    'Estado de Cuota',
    'Monto Cuota (ARS)',
    'Fecha de Pago',
    'Banco / Medio',
    'Nro. Operacion',
  ];

  const periodoTexto = formatearPeriodo(periodo?.mes, periodo?.anio);

  const filas = (alumnos || []).map((al) => {
    const cuota = al.cuotaActual;
    const estadoKey = cuota?.estado || 'PENDIENTE';
    const estadoLabel = ESTADOS_CUOTA_UI[estadoKey]?.label || estadoKey;
    const montoFormateado = formatearARS(cuota?.montoEsperado ?? dojo?.cuotaMensualBase ?? 0);
    const fechaPago = cuota?.fechaPago
      ? formatearFechaAR(cuota.fechaPago, { incluirHora: false })
      : 'Sin acreditar';
    const banco = cuota?.movimientoConciliado?.bancoOrigen || '—';
    const nroOp = cuota?.movimientoConciliado?.numeroOperacion || '—';
    const titulares = (al.titularesAlternativos || []).join(' | ') || '—';

    return [
      al.nombreCompleto,
      formatearDNI(al.dni),
      al.telefono,
      al.email,
      titulares,
      periodoTexto,
      estadoLabel,
      montoFormateado,
      fechaPago,
      banco,
      nroOp,
    ]
      .map(escaparCeldaCsv)
      .join(';');
  });

  // BOM UTF-8 + directiva sep=; para compatibilidad inmediata con Excel en Windows
  const contenidoCsv = `\uFEFFsep=;\r\n${encabezados.map(escaparCeldaCsv).join(';')}\r\n${filas.join('\r\n')}`;

  const blob = new Blob([contenidoCsv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const slug = dojo?.slug || 'dojo';
  const mm = String(periodo?.mes || new Date().getMonth() + 1).padStart(2, '0');
  const yyyy = periodo?.anio || new Date().getFullYear();

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `TatamiPay_Cuotas_${slug}_${mm}-${yyyy}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Construye un mensaje cordial en español rioplatense listo para pegar en WhatsApp
 * con el monto en ARS, el Alias del dojo y el enlace directo al portal público de pago.
 */
export function construirRecordatorioWhatsApp({ alumno, dojo, periodo }) {
  const primerNombre = (alumno?.nombreCompleto || 'Hola').split(' ')[0];
  const nombreDojo = dojo?.nombre || 'el Dojo';
  const periodoTexto = formatearPeriodo(periodo?.mes, periodo?.anio);
  const monto = formatearARS(alumno?.cuotaActual?.montoEsperado ?? dojo?.cuotaMensualBase ?? 0);
  const alias = dojo?.aliasCbu || '';
  const urlPortal = `${window.location.origin}/pagar/${dojo?.slug || 'tauro'}`;
  const estaVencida = alumno?.cuotaActual?.estado === 'VENCIDA';

  if (estaVencida) {
    return `¡Hola ${primerNombre}! 🥋 Te escribimos de ${nombreDojo} para avisarte que figura pendiente de regularización tu cuota de ${periodoTexto} (${monto}). Podés transferir al Alias *${alias}* e informar tu pago en 10 segundos desde acá: ${urlPortal} ¡Muchas gracias!`;
  }

  return `¡Hola ${primerNombre}! 🥋 Te recordamos desde ${nombreDojo} la cuota correspondiente a ${periodoTexto} (${monto}). Podés transferir al Alias *${alias}* y registrar tu comprobante sin contraseña acá: ${urlPortal} ¡Nos vemos en el tatami!`;
}
