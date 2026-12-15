const MESES_ES = [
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

export function limpiarTelefonoWhatsApp(telefono) {
  if (!telefono) return '';
  return String(telefono).replace(/\D/g, '');
}

export function construirWhatsappUrl(telefono, mensaje = '') {
  const digitos = limpiarTelefonoWhatsApp(telefono);
  if (digitos.length < 8) return null;
  if (!mensaje) return `https://wa.me/${digitos}`;
  return `https://wa.me/${digitos}?text=${encodeURIComponent(mensaje)}`;
}

export function construirWhatsappChatDirectoUrl(telefono) {
  return construirWhatsappUrl(telefono, '');
}

export function formatearMontoRegional(monto, moneda = 'USD', pais = 'VE') {
  const num = Number(monto || 0);
  const mon = String(moneda || (pais === 'AR' ? 'ARS' : 'USD')).toUpperCase();

  if (mon === 'VES') {
    return `Bs. ${num.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (mon === 'ARS') {
    return `$ ${num.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (mon === 'EUR') {
    return `€ ${num.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `$ ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
}

function formatearPeriodoNombre(mes, anio) {
  const idx = Number(mes) - 1;
  const nombreMes = MESES_ES[idx] || `Mes ${mes}`;
  return anio ? `${nombreMes} ${anio}` : nombreMes;
}

function formatearFechaCorta(fecha) {
  if (!fecha) return null;
  const d = new Date(fecha);
  if (Number.isNaN(d.getTime())) return null;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function resumirDatosBancariosDojo(dojo = {}) {
  const pais = String(dojo.pais || 'VE').toUpperCase() === 'AR' ? 'AR' : 'VE';

  if (pais === 'AR') {
    const partes = [];
    if (dojo.bancoPrincipal) partes.push(dojo.bancoPrincipal);
    if (dojo.aliasCbu) partes.push(`Alias: ${dojo.aliasCbu}`);
    if (dojo.cbuCvu) partes.push(`CBU/CVU: ${dojo.cbuCvu}`);
    return partes.join(' | ') || 'Transferencia bancaria';
  }

  // Modalidad Venezuela (Pago Móvil estructurado o resumen)
  let pmBanco = dojo.pagoMovilBanco || dojo.bancoPrincipal || '';
  let pmTel = dojo.pagoMovilTelefono || '';
  let pmCi = dojo.pagoMovilCedula || '';

  if ((!pmTel || !pmCi) && dojo.datosPagoMovil) {
    try {
      const parsed = JSON.parse(dojo.datosPagoMovil);
      pmBanco = pmBanco || parsed.banco || '';
      pmTel = pmTel || parsed.telefono || '';
      pmCi = pmCi || parsed.cedulaRif || '';
    } catch {
      return String(dojo.datosPagoMovil);
    }
  }

  const partesVe = [];
  if (pmBanco) partesVe.push(`Banco: ${pmBanco}`);
  if (pmTel) partesVe.push(`Tel: ${pmTel}`);
  if (pmCi) partesVe.push(`CI/RIF: ${pmCi}`);
  if (partesVe.length > 0) return `Pago Móvil (${partesVe.join(' · ')})`;
  if (dojo.aliasCbu) return dojo.aliasCbu;
  return dojo.bancoPrincipal || 'Pago Móvil / Transferencia';
}

export function resolverPortalUrl(dojo, baseUrl) {
  const base = (baseUrl || process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
  return `${base}/pagar/${dojo?.slug || 'mi-dojo'}`;
}

/**
 * Plantilla 1: Recordatorio de cobro (AR / VE)
 */
export function recordatorioCobro({ dojo, alumno, cuota, portalUrl }) {
  const primerNombre = String(alumno?.nombreCompleto || 'Hola').trim().split(/\s+/)[0];
  const nombreDojo = dojo?.nombre || 'tu Dojo';
  const pais = String(dojo?.pais || 'VE').toUpperCase() === 'AR' ? 'AR' : 'VE';
  const moneda = dojo?.moneda || (pais === 'AR' ? 'ARS' : 'USD');

  const periodoTexto = formatearPeriodoNombre(cuota?.mes, cuota?.anio);
  const montoBase = Number(cuota?.montoEsperado ?? dojo?.cuotaMensualBase ?? 0);
  let montoTexto = formatearMontoRegional(montoBase, moneda, pais);

  // Equivalente en Bs. si es VE con tasa BCV configurada
  if (pais === 'VE' && moneda === 'USD' && Number(dojo?.tasaBcv) > 0) {
    const montoBs = Math.round(montoBase * Number(dojo.tasaBcv) * 100) / 100;
    montoTexto += ` (o ${formatearMontoRegional(montoBs, 'VES', 'VE')} a tasa BCV)`;
  } else if (pais === 'VE' && moneda === 'EUR' && Number(dojo?.tasaEuro) > 0) {
    const montoBs = Math.round(montoBase * Number(dojo.tasaEuro) * 100) / 100;
    montoTexto += ` (o ${formatearMontoRegional(montoBs, 'VES', 'VE')} a tasa Euro BCV)`;
  }

  const datosBancarios = resumirDatosBancariosDojo(dojo);
  const urlFinal = portalUrl || resolverPortalUrl(dojo);

  const diaLimite = alumno?.diaVencimientoPersonal ?? dojo?.diaVencimientoDefault ?? 10;
  const fechaLimiteTexto = cuota?.fechaLimiteReporte
    ? formatearFechaCorta(cuota.fechaLimiteReporte)
    : cuota?.mes && cuota?.anio
      ? `${String(diaLimite).padStart(2, '0')}/${String(cuota.mes).padStart(2, '0')}/${cuota.anio}`
      : `día ${diaLimite} del mes`;

  const texto =
    pais === 'AR'
      ? `¡Hola ${primerNombre}! 🥋 Te escribimos de *${nombreDojo}* para recordarte tu cuota de *${periodoTexto}* por *${montoTexto}*.\n\n📌 *Datos para transferir:* ${datosBancarios}\n📅 *Fecha límite para reportar:* ${fechaLimiteTexto}\n\n📲 Una vez realizada la transferencia, reportala en 10 segundos acá: ${urlFinal}\n¡Muchas gracias y nos vemos en clase!`
      : `¡Hola ${primerNombre}! 🥋 Te escribimos de *${nombreDojo}* para recordarte tu mensualidad de *${periodoTexto}* por *${montoTexto}*.\n\n📌 *Datos de pago:* ${datosBancarios}\n📅 *Fecha límite para reportar:* ${fechaLimiteTexto}\n\n📲 Al realizar el pago, repórtalo en 10 segundos aquí para quedar solvente: ${urlFinal}\n¡Muchas gracias!`;

  return {
    texto,
    url: construirWhatsappUrl(alumno?.telefono, texto),
  };
}

/**
 * Plantilla 2: Confirmación de pago verificado
 */
export function pagoVerificado({ dojo, alumno, cuota }) {
  const primerNombre = String(alumno?.nombreCompleto || 'Hola').trim().split(/\s+/)[0];
  const nombreDojo = dojo?.nombre || 'tu Dojo';
  const pais = String(dojo?.pais || 'VE').toUpperCase() === 'AR' ? 'AR' : 'VE';
  const moneda = dojo?.moneda || (pais === 'AR' ? 'ARS' : 'USD');
  const periodoTexto = formatearPeriodoNombre(cuota?.mes, cuota?.anio);
  const montoTexto = formatearMontoRegional(
    cuota?.montoEsperado ?? dojo?.cuotaMensualBase ?? 0,
    moneda,
    pais
  );

  const texto =
    pais === 'AR'
      ? `¡Hola ${primerNombre}! ✅ Confirmamos que recibimos y verificamos tu pago de *${periodoTexto}* (${montoTexto}) en *${nombreDojo}*. Tu mensualidad ya figura *al día*. ¡Nos vemos en el tatami! 🥋`
      : `¡Hola ${primerNombre}! ✅ Confirmamos que recibimos y verificamos tu pago de *${periodoTexto}* (${montoTexto}) en *${nombreDojo}*. Ya figuras *solvente* este mes. ¡Nos vemos en el tatami! 🥋`;

  return {
    texto,
    url: construirWhatsappUrl(alumno?.telefono, texto),
  };
}

/**
 * Plantilla 3: Aviso respetuoso de pago no verificado / erróneo
 */
export function alertaPagoNoVerificado({ dojo, alumno, cuota, motivoRechazo, portalUrl }) {
  const primerNombre = String(alumno?.nombreCompleto || 'Hola').trim().split(/\s+/)[0];
  const nombreDojo = dojo?.nombre || 'tu Dojo';
  const pais = String(dojo?.pais || 'VE').toUpperCase() === 'AR' ? 'AR' : 'VE';
  const periodoTexto = formatearPeriodoNombre(cuota?.mes, cuota?.anio);
  const urlFinal = portalUrl || resolverPortalUrl(dojo);
  const refTexto = cuota?.referenciaBancaria ? ` (Ref: ${cuota.referenciaBancaria})` : '';
  const detalleMotivo = motivoRechazo ? `\n📝 *Detalle:* ${motivoRechazo}` : '';

  const texto =
    pais === 'AR'
      ? `Hola ${primerNombre}, te escribimos de *${nombreDojo}*. 🙏 No pudimos verificar en nuestro banco el pago que reportaste para *${periodoTexto}*${refTexto}.${detalleMotivo}\n\nPor favor revisá el número de operación y volvé a subir el comprobante correcto acá: ${urlFinal} o respondé este mensaje para ayudarte.`
      : `Hola ${primerNombre}, te escribimos de *${nombreDojo}*. 🙏 No pudimos confirmar en nuestro banco el pago que reportaste para *${periodoTexto}*${refTexto}.${detalleMotivo}\n\nPor favor verifica la referencia y vuelve a reportar tu comprobante aquí: ${urlFinal} o respóndenos por este chat para ayudarte.`;

  return {
    texto,
    url: construirWhatsappUrl(alumno?.telefono, texto),
  };
}
