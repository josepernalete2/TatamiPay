import {
  extraerFechaAcreditacionUniversal,
  extraerMontoCorreoUniversal,
  extraerNumeroOperacionUniversal,
  extraerRemitenteNombreUniversal,
  generarReferenciaFallback,
  limpiarTextoCorreo,
} from '../common.js';

export const CATALOGO_BANCOS_AR = [
  { nombre: 'Mercado Pago', regex: /\b(mercado\s*pago|mercadopago|mp\s+transferencia|cvu\s*00000031)\b/i },
  { nombre: 'Banco Galicia', regex: /\b(banco\s*galicia|galicia|online\s*banking\s*galicia)\b/i },
  { nombre: 'Banco Santander', regex: /\b(santander|banco\s*santander|santander\s*r[ií]o)\b/i },
  { nombre: 'BBVA Argentina', regex: /\b(bbva\s*argentina|bbva\s*franc[eé]s|banco\s*franc[eé]s|\bbbva\b)\b/i },
  { nombre: 'Banco Macro', regex: /\b(banco\s*macro|macro\s*online|\bmacro\b)\b/i },
  { nombre: 'Banco Nación (BNA)', regex: /\b(banco\s*naci[oó]n|bna\+|\bbna\b)\b/i },
  { nombre: 'Banco Provincia', regex: /\b(banco\s*provincia|cuenta\s*dni|\bbapro\b)\b/i },
  { nombre: 'Banco Ciudad', regex: /\b(banco\s*ciudad)\b/i },
  { nombre: 'Brubank', regex: /\b(brubank)\b/i },
  { nombre: 'Ualá', regex: /\b(ual[aá]|uala\s*bis)\b/i },
  { nombre: 'Naranja X', regex: /\b(naranja\s*x)\b/i },
  { nombre: 'Personal Pay', regex: /\b(personal\s*pay)\b/i },
  { nombre: 'Banco ICBC', regex: /\b(banco\s*icbc|\bicbc\b)\b/i },
  { nombre: 'Banco HSBC', regex: /\b(banco\s*hsbc|\bhsbc\b)\b/i },
  { nombre: 'Banco Patagonia', regex: /\b(banco\s*patagonia|\bpatagonia\b)\b/i },
  { nombre: 'Banco Supervielle', regex: /\b(banco\s*supervielle|\bsupervielle\b)\b/i },
  { nombre: 'Banco Credicoop', regex: /\b(banco\s*credicoop|\bcredicoop\b)\b/i },
];

export function detectarBancoAR(texto, metadata = {}) {
  const fuente = `${metadata.remitenteEmail || ''} ${metadata.asunto || ''} ${texto}`.toLowerCase();
  for (const banco of CATALOGO_BANCOS_AR) {
    if (banco.regex.test(fuente)) {
      return banco.nombre;
    }
  }
  return 'Transferencia Bancaria AR';
}

export function extraerCuitCuilAR(texto) {
  if (!texto) return null;

  const regexCuitCtx =
    /(?:cuit|cuil|cuit\/cuil|identificaci[oó]n(?:\s+tributaria)?)(?:\s+del\s+(?:ordenante|remitente|origen))?\s*[:#-]?\s*(?<!\d)(20|23|24|27|30|33|34)[-\s.]?(\d{8})[-\s.]?(\d)(?!\d)/i;
  const matchCtx = texto.match(regexCuitCtx);
  if (matchCtx) {
    return `${matchCtx[1]}-${matchCtx[2]}-${matchCtx[3]}`;
  }

  const regexCuitGen = /(?<![\d-])(20|23|24|27|30|33|34)[-\s](\d{8})[-\s](\d)(?![\d-])/g;
  const matchGen = regexCuitGen.exec(texto);
  if (matchGen) {
    return `${matchGen[1]}-${matchGen[2]}-${matchGen[3]}`;
  }

  const regexCuitSinGuion =
    /(?:cuit|cuil)\s*[:#-]?\s*(?<!\d)(20|23|24|27|30|33|34)(\d{8})(\d)(?!\d)/i;
  const matchSinGuion = texto.match(regexCuitSinGuion);
  if (matchSinGuion) {
    return `${matchSinGuion[1]}-${matchSinGuion[2]}-${matchSinGuion[3]}`;
  }

  return null;
}

export function detectarMonedaAR(texto = '') {
  if (/\b(?:USD|US\$|U\$S)\b/i.test(texto)) return 'USD';
  return 'ARS';
}

/**
 * Parser especializado para Argentina (Mercado Pago, Galicia, Santander, BBVA, Macro, Brubank, Ualá, CVU/Alias).
 * Devuelve el contrato estándar + metadatos fiscales para conciliación.
 */
export function parsearCorreoAR(textoCorreo, metadata = {}) {
  const textoLimpio = limpiarTextoCorreo(textoCorreo);
  const textoCombinado = metadata.asunto ? `${metadata.asunto}\n${textoLimpio}` : textoLimpio;

  const bancoOrigen = detectarBancoAR(textoCombinado, metadata);
  const moneda = detectarMonedaAR(textoCombinado);
  const monto = extraerMontoCorreoUniversal(textoCombinado);
  const documentoFiscal = extraerCuitCuilAR(textoCombinado);
  const titularOrigen = extraerRemitenteNombreUniversal(textoCombinado);
  const fecha = extraerFechaAcreditacionUniversal(textoCombinado, metadata.fechaRecibido, 'AR');

  let referencia = extraerNumeroOperacionUniversal(textoCombinado);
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
    remitenteNombre: titularOrigen || 'Remitente sin identificar',
    remitenteCuitCuil: documentoFiscal,
    documentoFiscal,
    telefonoOrigen: null,
    fechaAcreditacion: fecha,
    textoLimpio,
  };
}
