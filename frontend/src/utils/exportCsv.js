import {
  ESTADOS_CUOTA_UI,
  formatCurrency,
  formatearDocumento,
  formatearFechaAR,
  formatearPeriodo,
} from './formatters.js';

function escaparCeldaCsv(valor) {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  const limpio = texto.replace(/"/g, '""');
  return `"${limpio}"`;
}

/**
 * Descarga un archivo CSV con BOM UTF-8 (\uFEFF) y separador `;` adaptado a la moneda
 * y etiqueta de documento configurada en el dojo.
 */
export function descargarReporteCuotasCSV({ dojo, periodo, alumnos }) {
  const moneda = dojo?.moneda || 'USD';
  const pais = dojo?.pais || 'VE';
  const docLabel = dojo?.identificadorFiscalLabel || 'Documento';

  const encabezados = [
    'Alumno',
    docLabel,
    'Telefono',
    'Email',
    'Pagadores Alternativos',
    'Periodo',
    'Estado de Cuota',
    `Monto Cuota (${moneda})`,
    'Fecha de Pago',
    'Banco / Medio',
    'Nro. Referencia',
  ];

  const periodoTexto = formatearPeriodo(periodo?.mes, periodo?.anio);

  const filas = (alumnos || []).map((al) => {
    const cuota = al.cuotaActual;
    const estadoKey = cuota?.estado || 'PENDIENTE';
    const estadoLabel = ESTADOS_CUOTA_UI[estadoKey]?.label || estadoKey;
    const montoFormateado = formatCurrency(
      cuota?.montoEsperado ?? dojo?.cuotaMensualBase ?? 0,
      moneda,
      pais
    );
    const fechaPago = cuota?.fechaPago
      ? formatearFechaAR(cuota.fechaPago, { incluirHora: false })
      : 'Falta pagar';
    const banco = cuota?.movimientoConciliado?.bancoOrigen || '—';
    const nroOp = cuota?.movimientoConciliado?.numeroOperacion || '—';
    const titulares = (al.titularesAlternativos || []).join(' | ') || '—';

    return [
      al.nombreCompleto,
      formatearDocumento(al.dni),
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

  const contenidoCsv = `\uFEFFsep=;\r\n${encabezados.map(escaparCeldaCsv).join(';')}\r\n${filas.join('\r\n')}`;

  const blob = new Blob([contenidoCsv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const slug = dojo?.slug || 'mi-dojo';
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
 * Construye un mensaje cordial listo para enviar por WhatsApp adaptado a la moneda y método de pago del dojo.
 */
export function construirRecordatorioWhatsApp({ alumno, dojo, periodo }) {
  const primerNombre = (alumno?.nombreCompleto || 'Hola').split(' ')[0];
  const nombreDojo = dojo?.nombre || 'el Dojo';
  const periodoTexto = formatearPeriodo(periodo?.mes, periodo?.anio);
  const moneda = dojo?.moneda || 'USD';
  const pais = dojo?.pais || 'VE';
  const monto = formatCurrency(
    alumno?.cuotaActual?.montoEsperado ?? dojo?.cuotaMensualBase ?? 0,
    moneda,
    pais
  );
  const labelMetodo = dojo?.datosTransferenciaLabel || 'Datos de pago';
  const datosPago = dojo?.aliasCbu || '';
  const urlPortal = `${window.location.origin}/pagar/${dojo?.slug || 'mi-dojo'}`;
  const estaVencida = alumno?.cuotaActual?.estado === 'VENCIDA';

  if (estaVencida) {
    return `¡Hola ${primerNombre}! 🥋 Te escribimos de ${nombreDojo} para recordarte que tenés pendiente de pago tu cuota de ${periodoTexto} (${monto}). Podés abonar por ${labelMetodo}: *${datosPago}* y subir tu comprobante en 10 segundos acá: ${urlPortal} ¡Muchas gracias!`;
  }

  return `¡Hola ${primerNombre}! 🥋 Te recordamos desde ${nombreDojo} la cuota de ${periodoTexto} (${monto}). Podés transferir a ${labelMetodo}: *${datosPago}* y subir tu comprobante acá: ${urlPortal} ¡Nos vemos en clase!`;
}
