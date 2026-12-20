import {
  extraerFechaAcreditacionUniversal,
  extraerMontoCorreoUniversal,
  extraerNumeroOperacionUniversal,
  extraerRemitenteNombreUniversal,
  generarReferenciaFallback,
  limpiarTextoCorreo,
  parsearMontoUniversal,
} from '../common.js';

export const CATALOGO_BANCOS_VE = [
  {
    nombre: 'Banco de Venezuela (BDV)',
    regex: /\b(banco\s+de\s+venezuela|bdvenlinea|pagom[oó]vilbdv|bdv|2661|2662)\b/i,
  },
  { nombre: 'Banesco', regex: /\b(banesco|banesconline)\b/i },
  {
    nombre: 'Banco Mercantil',
    regex: /\b(banco\s*mercantil|mercantil\s+en\s+l[ií]nea|tpago|mercantil|24024)\b/i,
  },
  {
    nombre: 'BBVA Provincial',
    regex: /\b(bbva\s*provincial|banco\s*provincial|provinet|dinero\s+r[aá]pido|provincial)\b/i,
  },
  { nombre: 'Bancamiga', regex: /\b(bancamiga)\b/i },
  { nombre: 'Banco Nacional de Crédito (BNC)', regex: /\b(banco\s+nacional\s+de\s+cr[eé]dito|bncnet|bnc)\b/i },
  { nombre: 'Banplus', regex: /\b(banplus)\b/i },
  { nombre: 'Banco Exterior', regex: /\b(banco\s*exterior|exterior\s+nexu)\b/i },
  { nombre: 'Banco Bicentenario', regex: /\b(banco\s*bicentenario|bicentenario)\b/i },
  { nombre: 'Banco del Tesoro', regex: /\b(banco\s+del\s+tesoro|tesoro)\b/i },
  { nombre: 'BFC (Banco Fondo Común)', regex: /\b(banco\s+fondo\s+com[uú]n|\bbfc\b)\b/i },
  { nombre: 'Banco Caroní', regex: /\b(banco\s*caron[ií]|\bcaron[ií]\b)\b/i },
  { nombre: 'Banco Activo', regex: /\b(banco\s*activo)\b/i },
  { nombre: 'Bancaribe', regex: /\b(bancaribe)\b/i },
  { nombre: '100% Banco', regex: /100%\s*banco/i },
  { nombre: 'Banco Plaza', regex: /\b(banco\s*plaza)\b/i },
  { nombre: 'Sofitasa', regex: /\b(sofitasa)\b/i },
  { nombre: 'Mi Banco', regex: /\b(mi\s+banco)\b/i },
  { nombre: 'DelSur', regex: /\b(delsur|banco\s+delsur)\b/i },
  { nombre: 'Bancrecer', regex: /\b(bancrecer)\b/i },
  { nombre: 'Binance Pay', regex: /\b(binance\s*pay|binance)\b/i },
  { nombre: 'Zelle', regex: /\b(zelle|zellepay)\b|\bsent\s+you\s+\$[0-9]|\bZEL[A-Z0-9]{5,}\b/i },
];

export function detectarBancoVE(texto, metadata = {}) {
  const fuente = `${metadata.remitenteEmail || ''} ${metadata.asunto || ''} ${texto}`.toLowerCase();
  for (const banco of CATALOGO_BANCOS_VE) {
    if (banco.regex.test(fuente)) {
      return banco.nombre;
    }
  }
  if (/\bpago\s*m[oó]vil\b/i.test(fuente)) {
    return 'Pago Móvil Interbancario';
  }
  return 'Transferencia Bancaria VE';
}

export function extraerTelefonoPagoMovilVE(texto) {
  if (!texto) return null;
  const regexTelVe =
    /(?:tel[eé]fono(?:\s+origen)?|celular|m[oó]vil|origen)?\s*[:#-]?\s*(?:\+?58[-\s.]?|0)(412|414|424|416|426)[-\s.]?(\d{3})[-\s.]?(\d{4})\b/i;
  const match = texto.match(regexTelVe);
  if (match) {
    return `0${match[1]}-${match[2]}${match[3]}`;
  }
  return null;
}

export function extraerCedulaRifVE(texto) {
  if (!texto) return null;

  // 1. Con prefijo venezolano explícito (V-, E-, J-, P-, G-)
  const regexVe =
    /(?:c[eé]dula|ci|rif|documento|identificaci[oó]n|pagador|ordenante|origen)?\s*[:#-]?\s*\b([VEJPG])[-\s.]?(\d{1,3}(?:\.\d{3}){1,2}|\d{5,9})(?:[-\s.](\d))?\b/i;
  const matchVe = texto.match(regexVe);
  if (matchVe) {
    const letra = matchVe[1].toUpperCase();
    const cuerpo = matchVe[2].replace(/\D/g, '');
    const digitoRif = matchVe[3];
    if (cuerpo.length >= 5 && cuerpo.length <= 9) {
      return digitoRif ? `${letra}-${cuerpo}-${digitoRif}` : `${letra}-${cuerpo}`;
    }
  }

  // 2. BDV Pago Móvil sin prefijo V- (ej. "Cedula: 18456789" o "Cédula: 18.456.789")
  const regexSinPrefijo =
    /(?:c[eé]dula|c\.?i\.?|documento(?:\s+de\s+identidad)?|identificaci[oó]n)\s*[:#-]?\s*(\d{1,3}(?:\.\d{3}){1,2}|\d{6,9})\b/i;
  const matchSinPrefijo = texto.match(regexSinPrefijo);
  if (matchSinPrefijo) {
    const soloNum = matchSinPrefijo[1].replace(/\D/g, '');
    if (soloNum.length >= 6 && soloNum.length <= 9) {
      return soloNum;
    }
  }

  return null;
}

export function extraerZelleExtras(texto = '') {
  if (!texto) return { memo: null, remitenteEmailDetectado: null };

  const matchMemo = texto.match(/(?:memo|note|nota|concepto)\s*[:=-]\s*([^\n\r]{2,120})/i);
  const memo = matchMemo?.[1] ? matchMemo[1].trim() : null;

  const matchEmail = texto.match(
    /(?:from|sender|remitente|email|correo|enviado\s+por)[^\n\r@]{0,50}?[\s:=-]([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})\b/i
  );
  const matchEmailFallback =
    matchEmail || texto.match(/\b([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})\b/i);
  const remitenteEmailDetectado = matchEmailFallback?.[1]
    ? matchEmailFallback[1].trim().toLowerCase()
    : null;

  return { memo, remitenteEmailDetectado };
}

export function extraerMontoSmsVE(texto = '') {
  if (!texto) return null;
  const patrones = [
    /(?:Bs\.?\s*[DS]?|VES)\s*[:=-]?\s*([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,][0-9]{1,2})?|[0-9]+(?:[.,][0-9]{1,2})?)/i,
    /([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,][0-9]{1,2})?|[0-9]+(?:[.,][0-9]{1,2})?)\s*(?:Bs\.?|VES|Bol[ií]vares)\b/i,
  ];
  for (const regex of patrones) {
    const match = texto.match(regex);
    if (match?.[1]) {
      const val = parsearMontoUniversal(match[1]);
      if (val !== null && val > 0) return val;
    }
  }
  return null;
}

export function extraerReferenciaSmsVE(texto = '') {
  if (!texto) return null;
  const patrones = [
    /(?:ref(?:erencia)?\.?|operaci[oó]n|nro\.?\s*(?:de\s*)?(?:operaci[oó]n|ref(?:erencia)?|comprobante)?|comprobante|secuencia)\s*[:#=-]?\s*([0-9]{4,12})\b/i,
  ];
  for (const regex of patrones) {
    const match = texto.match(regex);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  return null;
}

export function detectarMonedaVE(texto = '', monedaFallback = 'USD') {
  if (/\b(?:VES|Bol[ií]vares|Bs\.?\s*D?|Bs\.?\s*S?)\b|(?:^|\s)Bs\.?\s*[0-9]/i.test(texto)) {
    return 'VES';
  }
  if (/\b(?:USDT|USD|US\$|U\$S|zelle|binance\s*pay|d[oó]lares)\b/i.test(texto)) {
    return 'USD';
  }
  if (/\b(?:EUR|euros?)\b|€/i.test(texto)) {
    return 'EUR';
  }
  if (/\b(?:ARS|AR\$|pesos\s+argentinos)\b/i.test(texto)) {
    return 'ARS';
  }
  return monedaFallback || 'USD';
}

/**
 * Parser especializado para Venezuela (Banesco, Mercantil/Tpago, BDV, Bancamiga, BBVA Provincial, BNC, Binance Pay, Zelle).
 * Devuelve el contrato estándar + metadatos de Pago Móvil (Cédula/RIF y teléfono origen) y Zelle (memo/email).
 */
export function parsearCorreoVE(textoCorreo, metadata = {}) {
  const textoLimpio = limpiarTextoCorreo(textoCorreo);
  const textoCombinado = metadata.asunto ? `${metadata.asunto}\n${textoLimpio}` : textoLimpio;

  const bancoOrigen = detectarBancoVE(textoCombinado, metadata);
  const moneda = detectarMonedaVE(textoCombinado, metadata.moneda || 'USD');
  const monto = extraerMontoSmsVE(textoCombinado) ?? extraerMontoCorreoUniversal(textoCombinado);
  const documentoFiscal = extraerCedulaRifVE(textoCombinado);
  const telefonoOrigen = extraerTelefonoPagoMovilVE(textoCombinado);
  const zelleExtras =
    bancoOrigen === 'Zelle' ? extraerZelleExtras(textoCombinado) : { memo: null, remitenteEmailDetectado: null };
  const titularOrigen =
    extraerRemitenteNombreUniversal(textoCombinado) || zelleExtras.remitenteEmailDetectado || null;
  const fecha = extraerFechaAcreditacionUniversal(textoCombinado, metadata.fechaRecibido, 'VE');

  const remitenteCuitCuil =
    documentoFiscal && telefonoOrigen
      ? `${documentoFiscal} · ${telefonoOrigen}`
      : documentoFiscal || telefonoOrigen || null;

  let referencia =
    extraerReferenciaSmsVE(textoCombinado) || extraerNumeroOperacionUniversal(textoCombinado);
  let numeroOperacionAutogenerado = false;

  if (!referencia) {
    referencia = generarReferenciaFallback(textoLimpio);
    numeroOperacionAutogenerado = true;
  }

  return {
    // Contrato estándar obligatorio
    monto,
    moneda,
    referencia,
    fecha,
    bancoOrigen,
    titularOrigen,

    // Compatibilidad con motor de identidad y campos históricos
    numeroOperacion: referencia,
    numeroOperacionAutogenerado,
    remitenteNombre:
      titularOrigen || (telefonoOrigen ? `Pago Móvil ${telefonoOrigen}` : 'Remitente sin identificar'),
    remitenteCuitCuil,
    documentoFiscal,
    telefonoOrigen,
    memo: zelleExtras.memo,
    remitenteEmailDetectado: zelleExtras.remitenteEmailDetectado,
    fechaAcreditacion: fecha,
    textoLimpio,
  };
}
