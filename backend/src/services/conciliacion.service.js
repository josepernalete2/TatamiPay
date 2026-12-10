import crypto from 'node:crypto';
import prisma from '../lib/prisma.js';

const VENTANA_72_HORAS_MS = 72 * 60 * 60 * 1000;

const MESES_ES_EN = {
  enero: 0,
  ene: 0,
  january: 0,
  jan: 0,
  febrero: 1,
  feb: 1,
  february: 1,
  marzo: 2,
  mar: 2,
  march: 2,
  abril: 3,
  abr: 3,
  april: 3,
  apr: 3,
  mayo: 4,
  may: 4,
  junio: 5,
  jun: 5,
  june: 5,
  julio: 6,
  jul: 6,
  july: 6,
  agosto: 7,
  ago: 7,
  august: 7,
  aug: 7,
  septiembre: 8,
  setiembre: 8,
  sep: 8,
  set: 8,
  september: 8,
  octubre: 9,
  oct: 9,
  october: 9,
  noviembre: 10,
  nov: 10,
  november: 10,
  diciembre: 11,
  dic: 11,
  december: 11,
  dec: 11,
};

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

/**
 * Limpia HTML básico y entidades comunes presentes en correos bancarios reenviados o webhooks.
 * @param {string} raw
 * @returns {string}
 */
export function limpiarTextoCorreo(raw = '') {
  if (!raw || typeof raw !== 'string') return '';

  return raw
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|tr|li|h[1-6])\s*>/gi, '\n')
    .replace(/<\/\s*(td|th)\s*>/gi, ' : ')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&aacute;/gi, 'á')
    .replace(/&eacute;/gi, 'é')
    .replace(/&iacute;/gi, 'í')
    .replace(/&oacute;/gi, 'ó')
    .replace(/&uacute;/gi, 'ú')
    .replace(/&ntilde;/gi, 'ñ')
    .replace(/&Aacute;/g, 'Á')
    .replace(/&Eacute;/g, 'É')
    .replace(/&Iacute;/g, 'Í')
    .replace(/&Oacute;/g, 'Ó')
    .replace(/&Uacute;/g, 'Ú')
    .replace(/&Ntilde;/g, 'Ñ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

/**
 * Convierte un string monetario universal ("Bs. 1.500,00", "$ 30.00", "$ 35.000,00", "USD 30", "EUR 45,50")
 * a número decimal con precisión de centavos.
 * @param {string | number} valorRaw
 * @returns {number | null}
 */
export function parsearMontoUniversal(valorRaw) {
  if (typeof valorRaw === 'number' && Number.isFinite(valorRaw)) {
    return Math.round(valorRaw * 100) / 100;
  }
  if (!valorRaw || typeof valorRaw !== 'string') return null;

  let limpio = valorRaw
    .replace(
      /(?:Bs\.?\s*D?\.?|Bs\.?\s*S?\.?|VES|Bol[ií]vares|ARS|AR\$|USD|US\$|U\$S|EUR|COP|MXN|CLP|PEN|BRL|€|\$|\s)/gi,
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
      // Formato latino (VE / AR / ES): 1.500,00 o 35.000,00
      limpio = limpio.replace(/\./g, '').replace(',', '.');
    } else {
      // Formato anglosajón (Zelle / US): 1,500.00
      limpio = limpio.replace(/,/g, '');
    }
  } else if (tieneComa) {
    const partes = limpio.split(',');
    if (partes.length === 2 && partes[1].length <= 2) {
      limpio = `${partes[0]}.${partes[1]}`;
    } else {
      limpio = limpio.replace(/,/g, '');
    }
  } else if (tienePunto) {
    const partes = limpio.split('.');
    if (partes.length > 2) {
      limpio = limpio.replace(/\./g, '');
    } else if (partes.length === 2 && partes[1].length === 3) {
      // Punto seguido de exactamente 3 dígitos es separador de miles (ej. "35.000" o "1.500")
      limpio = `${partes[0]}${partes[1]}`;
    }
  }

  const numero = Number.parseFloat(limpio);
  if (!Number.isFinite(numero) || numero <= 0) return null;

  return Math.round(numero * 100) / 100;
}

// Alias de compatibilidad
export const parsearMontoFormatoAR = parsearMontoUniversal;

/**
 * Detecta la moneda mencionada en el texto del correo bancario o recurre a la moneda del dojo.
 * @param {string} texto
 * @param {string} [monedaFallback]
 * @returns {string}
 */
export function detectarMonedaCorreo(texto = '', monedaFallback = 'USD') {
  if (/\b(?:VES|Bol[ií]vares|Bs\.?\s*D?|Bs\.?\s*S?)\b|(?:^|\s)Bs\.?\s*[0-9]/i.test(texto)) {
    return 'VES';
  }
  if (/\b(?:ARS|AR\$|pesos\s+argentinos)\b/i.test(texto)) {
    return 'ARS';
  }
  if (/\b(?:EUR|euros?)\b|€/i.test(texto)) {
    return 'EUR';
  }
  if (/\b(?:USD|US\$|U\$S|zelle|d[oó]lares)\b/i.test(texto)) {
    return 'USD';
  }
  if (/\bCOP\b/i.test(texto)) return 'COP';
  if (/\bMXN\b/i.test(texto)) return 'MXN';

  return monedaFallback || 'USD';
}

/**
 * Detecta la entidad bancaria o billetera (Venezuela, Argentina e Internacional / Zelle).
 * @param {string} texto
 * @param {{ asunto?: string, remitenteEmail?: string, pais?: string }} metadata
 * @returns {string}
 */
export function detectarBancoUniversal(texto, metadata = {}) {
  const fuente = `${metadata.remitenteEmail || ''} ${metadata.asunto || ''} ${texto}`.toLowerCase();

  const bancos = [
    // Internacional / EEUU / Venezuela USD
    {
      nombre: 'Zelle',
      regex: /\b(zelle|zellepay)\b|\bsent\s+you\s+\$[0-9]|\bZEL[A-Z0-9]{5,}\b/i,
    },

    // Venezuela
    { nombre: 'Banesco', regex: /\b(banesco|banesconline)\b/i },
    { nombre: 'Banco Mercantil', regex: /\b(banco\s*mercantil|mercantil\s+en\s+l[ií]nea|\btpago\b|\bmercantil\b)\b/i },
    { nombre: 'Banco de Venezuela (BDV)', regex: /\b(banco\s+de\s+venezuela|bdvenlinea|pagomovilbdv|\bbdv\b)\b/i },
    { nombre: 'BBVA Provincial', regex: /\b(bbva\s*provincial|banco\s*provincial|provinet|\bprovincial\b)\b/i },
    { nombre: 'Bancamiga', regex: /\b(bancamiga)\b/i },
    { nombre: 'BNC', regex: /\b(banco\s+nacional\s+de\s+cr[eé]dito|bncnet|\bbnc\b)\b/i },
    { nombre: 'Bancaribe', regex: /\b(bancaribe)\b/i },

    // Argentina
    { nombre: 'Mercado Pago', regex: /\b(mercado\s*pago|mercadopago|mp\s+transferencia|cvu\s*00000031)\b/i },
    { nombre: 'Banco Galicia', regex: /\b(banco\s*galicia|galicia|online\s*banking\s*galicia)\b/i },
    { nombre: 'Santander', regex: /\b(santander|banco\s*santander|santander\s*r[ií]o)\b/i },
    { nombre: 'BBVA', regex: /\b(bbva|bbva\s*franc[eé]s|banco\s*franc[eé]s)\b/i },
    { nombre: 'Banco Macro', regex: /\b(banco\s*macro|macro\s*online|\bmacro\b)\b/i },
    { nombre: 'Brubank', regex: /\b(brubank)\b/i },
    { nombre: 'Ualá', regex: /\b(ual[aá]|uala\s*bis)\b/i },
    { nombre: 'Naranja X', regex: /\b(naranja\s*x)\b/i },
    { nombre: 'Banco Nación', regex: /\b(banco\s*naci[oó]n|bna\+|\bbna\b)\b/i },
    { nombre: 'Banco Provincia', regex: /\b(banco\s*provincia|cuenta\s*dni)\b/i },

    // Bancos Internacionales frecuentes con Zelle / Wire
    { nombre: 'Bank of America', regex: /\b(bank\s+of\s+america|bofa)\b/i },
    { nombre: 'Chase', regex: /\b(jpmorgan\s+chase|chase\s+bank|\bchase\b)\b/i },
    { nombre: 'Wells Fargo', regex: /\b(wells\s+fargo)\b/i },
    { nombre: 'PayPal', regex: /\b(paypal)\b/i },
    { nombre: 'Binance Pay', regex: /\b(binance\s*pay|binance)\b/i },
  ];

  for (const banco of bancos) {
    if (banco.regex.test(fuente)) {
      return banco.nombre;
    }
  }

  if (/\bpago\s*m[oó]vil\b/i.test(fuente)) {
    return 'Pago Móvil (VE)';
  }

  return 'Transferencia Bancaria';
}

export const detectarBancoOrigenAR = detectarBancoUniversal;

/**
 * Extrae y normaliza identificadores fiscales/personales:
 * - Venezuela: Cédula (V-12345678 / E-81234567) y RIF (J-40123456-7 / G-... / P-...)
 * - Argentina: CUIT / CUIL (XX-XXXXXXXX-X)
 * - Universal: Documento / Tax ID etiquetado
 * @param {string} texto
 * @returns {string | null}
 */
export function extraerDocumentoFiscalUniversal(texto) {
  if (!texto) return null;

  // 1. Venezuela: Cédula o RIF con prefijo V, E, J, P, G (ej. V-18456789, V18.456.789, J-40123456-7)
  const regexVeContextual =
    /(?:c[eé]dula|ci|rif|documento|identificaci[oó]n|pagador|ordenante|origen)?\s*[:#-]?\s*\b([VEJPG])[-\s.]?(\d{1,3}(?:\.\d{3}){1,2}|\d{5,9})(?:[-\s.](\d))?\b/i;
  const matchVe = texto.match(regexVeContextual);
  if (matchVe) {
    const letra = matchVe[1].toUpperCase();
    const cuerpo = matchVe[2].replace(/\D/g, '');
    const digitoRif = matchVe[3];
    if (cuerpo.length >= 5 && cuerpo.length <= 9) {
      return digitoRif ? `${letra}-${cuerpo}-${digitoRif}` : `${letra}-${cuerpo}`;
    }
  }

  // 2. Argentina: CUIT/CUIL etiquetado o general (sin colisionar con CBU/CVU de 22 dígitos)
  const regexCuitContextual =
    /(?:cuit|cuil|cuit\/cuil|identificaci[oó]n(?:\s+tributaria)?)(?:\s+del\s+(?:ordenante|remitente|origen))?\s*[:#-]?\s*(?<!\d)(20|23|24|27|30|33|34)[-\s.]?(\d{8})[-\s.]?(\d)(?!\d)/i;
  const matchCuitCtx = texto.match(regexCuitContextual);
  if (matchCuitCtx) {
    return `${matchCuitCtx[1]}-${matchCuitCtx[2]}-${matchCuitCtx[3]}`;
  }

  const regexCuitGeneral = /(?<![\d-])(20|23|24|27|30|33|34)[-\s](\d{8})[-\s](\d)(?![\d-])/g;
  const matchCuitGen = regexCuitGeneral.exec(texto);
  if (matchCuitGen) {
    return `${matchCuitGen[1]}-${matchCuitGen[2]}-${matchCuitGen[3]}`;
  }

  const regexCuitSinGuion =
    /(?:cuit|cuil)\s*[:#-]?\s*(?<!\d)(20|23|24|27|30|33|34)(\d{8})(\d)(?!\d)/i;
  const matchSinGuion = texto.match(regexCuitSinGuion);
  if (matchSinGuion) {
    return `${matchSinGuion[1]}-${matchSinGuion[2]}-${matchSinGuion[3]}`;
  }

  // 3. Universal: etiqueta explícita de Documento / ID / NIT / RUT
  const regexUniversalId =
    /(?:documento|dni|c[eé]dula|tax\s*id|id\s+del\s+(?:ordenante|pagador|remitente)|nit|rut)\s*[:#=-]\s*([A-Z0-9][A-Z0-9.-]{4,18})/i;
  const matchUni = texto.match(regexUniversalId);
  if (matchUni?.[1]) {
    return matchUni[1].trim();
  }

  return null;
}

export const extraerCuitCuilAR = extraerDocumentoFiscalUniversal;

/**
 * Extrae el monto acreditado (en USD, VES/Bs., ARS, EUR o formato universal).
 * @param {string} texto
 * @returns {number | null}
 */
function extraerMontoCorreoUniversal(texto) {
  const numPattern =
    '([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,][0-9]{1,2})?|[0-9]{1,9}(?:[.,][0-9]{1,2})?)';
  const monedaPrefix = '(?:Bs\\.?\\s*D?\\.?|Bs\\.?\\s*S?\\.?|VES|USD|US\\$|U\\$S|ARS|AR\\$|EUR|COP|MXN|€|\\$)';

  const patrones = [
    // 1. Etiquetas explícitas en español o inglés con símbolo/código de moneda antes o después
    new RegExp(
      `(?:monto(?:\\s+acreditado|\\s+recibido|\\s+de\\s+la\\s+operaci[oó]n)?|importe(?:\\s+total)?|amount|total(?:\\s+received|\\s+recibido)?|valor|acreditamos|recibiste|received|sent\\s+you|te\\s+transfirieron|te\\s+enviaron)\\s*(?:un\\s+pago(?:\\s+m[oó]vil)?\\s+(?:por|de)\\s*|una\\s+transferencia\\s+(?:por|de)\\s*)?[:=]?\\s*${monedaPrefix}\\s*${numPattern}`,
      'i'
    ),
    // 2. Etiqueta explícita seguida de número y luego código de moneda ("Monto: 1.500,00 Bs" / "Amount: 30.00 USD")
    new RegExp(
      `(?:monto(?:\\s+acreditado)?|importe|amount|total|valor)\\s*[:=]\\s*${numPattern}\\s*(?:Bs\\.?|VES|Bol[ií]vares|USD|ARS|EUR|pesos|d[oó]lares)?`,
      'i'
    ),
    // 3. Símbolo o código de moneda explícito seguido del importe ("Bs. 1.500,00", "$ 30.00", "USD 30", "$ 35.000,00")
    new RegExp(`${monedaPrefix}\\s*${numPattern}`, 'i'),
    // 4. Número seguido de moneda explícita ("1.500,00 Bs.", "30.00 USD")
    new RegExp(`${numPattern}\\s*(?:Bs\\.?|VES|USD|ARS|EUR)\\b`, 'i'),
  ];

  for (const patron of patrones) {
    const match = texto.match(patron);
    if (match?.[1]) {
      const monto = parsearMontoUniversal(match[1]);
      if (monto !== null && monto > 0) {
        return monto;
      }
    }
  }

  return null;
}

/**
 * Extrae el número de referencia / operación / comprobante (soportando referencias de Pago Móvil VE de 4 a 12 dígitos,
 * Zelle Confirmation Numbers, COELSA AR y Transaction IDs universales).
 * @param {string} texto
 * @returns {string | null}
 */
function extraerNumeroOperacionUniversal(texto) {
  const patrones = [
    // "Nro. de referencia: 849201", "Número de operación: 89451203948", "Transaction ID: TX-99281", "Confirmation number: ZEL99182"
    /(?:n[úu]mero|nro\.?|n[°º]|id|c[óo]digo|num\.?)?\s*(?:de\s+)?(?:referencia|operaci[óo]n|comprobante|transacci[óo]n|transferencia|movimiento|confirmaci[óo]n|identificaci[óo]n|coelsa|transaction(?:\s+id)?|confirmation(?:\s+number|\s+code)?|reference(?:\s+number|\s+id)?|receipt(?:\s+id)?)\s*[:#°º=-]\s*#?\s*([A-Z0-9][A-Z0-9-]{3,35})/i,
    // "Ref: 5839", "Ref. 00492817", "Operación #84920193"
    /\b(?:ref\.?|referencia|operaci[óo]n|comprobante|transacci[óo]n|confirmaci[óo]n)\s*(?:nro\.?|n[°º]|#|:|-)\s*#?\s*([A-Z0-9][A-Z0-9-]{3,35})/i,
    /\boperaci[óo]n\s+#([0-9]{4,25})\b/i,
  ];

  for (const patron of patrones) {
    const match = texto.match(patron);
    if (match?.[1]) {
      const candidato = match[1].trim();
      // Evitar capturar palabras genéricas como "BANCARIA" o "RECIBIDA"
      if (/\d/.test(candidato) || candidato.length >= 8) {
        return candidato;
      }
    }
  }

  return null;
}

function limpiarNombreExtraido(nombreRaw) {
  if (!nombreRaw) return '';

  return nombreRaw
    .replace(/\((?:cuit|cuil|dni|c[eé]dula|ci|rif|id)[^)]*\)/gi, '')
    .replace(/\b(?:cuit|cuil|dni|c[eé]dula|rif|cbu|cvu|alias|banco|cuenta|tel[eé]fono|celular|referencia|ref)\b.*$/i, '')
    .replace(/\s+(?:por|de|for)\s+(?:Bs\.?|VES|USD|US\$|ARS|AR\$|EUR|€|\$)\s*[0-9.,]+.*$/i, '')
    .replace(/\s+sent\s+you.*$/i, '')
    .replace(/^[\s:,-]+|[\s:.,;-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function esIdentificadorFiscalONumero(texto = '') {
  const t = texto.trim();
  if (!t) return true;
  // Descartar valores que sean Cédula/RIF (V-18456789), CUIT (20-12345678-9) o sin al menos 2 letras seguidas
  if (/^[VEJPG][-\s.]?\d{5,9}(?:[-\s.]?\d)?$/i.test(t)) return true;
  if (/^\d{2}[-\s.]?\d{7,8}[-\s.]?\d$/.test(t)) return true;
  if (!/[A-ZÁÉÍÓÚÑa-záéíóúñ]{2,}/.test(t)) return true;
  return false;
}

/**
 * Extrae el nombre del remitente / ordenante para bancos de Venezuela, Zelle, Argentina y formato Universal.
 * @param {string} texto
 * @returns {string | null}
 */
function extraerRemitenteNombreUniversal(texto) {
  const patronesEtiquetados = [
    /(?<!(?:cuit|cuil|dni|c[eé]dula|rif|documento|id)\s+(?:del\s+|de\s+)?)(?:nombre\s+(?:y\s+apellido\s+)?del\s+(?:ordenante|remitente|pagador|cliente)|cliente\s+origen|titular\s+(?:de\s+)?origen|beneficiario\s+origen|cuenta\s+origen\s+titular|ordenante|remitente|enviado\s+por|transferido\s+por|pagador|sent\s+by|sender(?:\s+name)?|payer)\s*[:=-]\s*([^\n\r|;]{3,70})/gi,
    /(?:^|\n)\s*(?:de|from|origen)\s*:\s*([A-ZÁÉÍÓÚÑa-záéíóúñ][A-ZÁÉÍÓÚÑa-záéíóúñ\s.,'-]{2,65})(?=\n|$|\s+(?:cuit|cuil|c[eé]dula|rif|cbu|cvu|banco|tel))/gim,
  ];

  const nombresBancosExcluidos =
    /^(mercado\s*pago|banco|santander|galicia|bbva|provincial|macro|brubank|ual[aá]|banesco|mercantil|bdv|bancamiga|bnc|zelle)$/i;

  for (const patron of patronesEtiquetados) {
    let match;
    while ((match = patron.exec(texto)) !== null) {
      if (match?.[1]) {
        const limpio = limpiarNombreExtraido(match[1]);
        if (
          limpio.length >= 3 &&
          !nombresBancosExcluidos.test(limpio) &&
          !esIdentificadorFiscalONumero(limpio)
        ) {
          return limpio;
        }
      }
    }
  }

  const patronesConversacionales = [
    // Zelle inglés: "Carlos Eduardo Rivas sent you $30.00" / "Zelle payment from Maria Rodriguez"
    /(?:^|\n)[ \t]*([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑa-záéíóúñ.'-]+(?:[ \t]+[A-ZÁÉÍÓÚÑa-záéíóúñ.'-]+){1,4})[ \t]+sent[ \t]+you[ \t]+(?:\$|USD|US\$|money|[0-9])/im,
    /zelle(?:[ \t]+payment)?[ \t]+from[ \t]+([A-ZÁÉÍÓÚÑa-záéíóúñ][A-ZÁÉÍÓÚÑa-záéíóúñ \t.,'-]{2,60}?)(?=[ \t]+(?:for|of|\$|USD|on)|[\n\r.]|$)/i,
    // Pago Móvil / Zelle / MP español: "Recibiste un Pago Móvil de CARLOS RIVAS\n" o "... por Bs. 1.500,00"
    /recibiste[ \t]+(?:una[ \t]+|un[ \t]+)?(?:transferencia|pago[ \t]+m[oó]vil|pago(?:[ \t]+con[ \t]+zelle)?|dinero)[ \t]+de[ \t]+([A-ZÁÉÍÓÚÑa-záéíóúñ][A-ZÁÉÍÓÚÑa-záéíóúñ \t.,'-]{2,60}?)(?=[ \t]+(?:por|de[ \t]+\$|de[ \t]+Bs|de[ \t]+USD|de[ \t]+ARS|Bs\.?|\$|con[ \t]+cuit|cuit|cuil|c[eé]dula|rif|el[ \t]+\d|en[ \t]+tu)|[\n\r.]|$)/i,
    /pago[ \t]+m[oó]vil[ \t]+(?:recibido[ \t]+)?de[ \t]*[:=-]?[ \t]*([A-ZÁÉÍÓÚÑa-záéíóúñ][A-ZÁÉÍÓÚÑa-záéíóúñ \t.,'-]{2,60}?)(?=[ \t]+(?:por|Bs\.?|\$|c[eé]dula|rif|tel)|[\n\r.]|$)/i,
    /te[ \t]+(?:transfiri[óo]|envi[óo](?:[ \t]+dinero)?|pag[óo])[ \t]+([A-ZÁÉÍÓÚÑa-záéíóúñ][A-ZÁÉÍÓÚÑa-záéíóúñ \t.,'-]{2,60}?)(?=[ \t]+(?:por|\$|Bs\.?|USD|ARS|cuit|c[eé]dula)|[\n\r.]|$)/i,
    /(?:^|\n)[ \t]*([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑa-záéíóúñ]+(?:[ \t]+[A-ZÁÉÍÓÚÑa-záéíóúñ]{2,}){1,4})[ \t]+te[ \t]+(?:transfiri[óo]|envi[óo])[ \t]+(?:dinero|una[ \t]+transferencia|un[ \t]+pago|\$|Bs|USD|ARS)/im,
  ];

  for (const patron of patronesConversacionales) {
    const match = texto.match(patron);
    if (match?.[1]) {
      const limpio = limpiarNombreExtraido(match[1]);
      if (limpio.length >= 3 && !nombresBancosExcluidos.test(limpio)) {
        return limpio;
      }
    }
  }

  return null;
}

function construirFechaRegional(anio, mesIndex, dia, hora = 12, minuto = 0, segundo = 0, pais = 'VE') {
  const offset = pais === 'VE' ? '-04:00' : pais === 'AR' ? '-03:00' : 'Z';
  const yyyy = String(anio).padStart(4, '0');
  const mm = String(mesIndex + 1).padStart(2, '0');
  const dd = String(dia).padStart(2, '0');
  const hh = String(hora).padStart(2, '0');
  const mi = String(minuto).padStart(2, '0');
  const ss = String(segundo).padStart(2, '0');
  const isoStr =
    offset === 'Z'
      ? `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}Z`
      : `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}${offset}`;
  const fecha = new Date(isoStr);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

function extraerFechaAcreditacionUniversal(texto, fechaFallback, pais = 'VE') {
  // 1. DD/MM/YYYY [HH:mm[:ss]]
  const regexNumerico =
    /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s*(?:,|a\s+las|at|-)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:hs\.?|horas|am|pm)?)?\b/i;
  const matchNum = texto.match(regexNumerico);
  if (matchNum) {
    const p1 = Number.parseInt(matchNum[1], 10);
    const p2 = Number.parseInt(matchNum[2], 10);
    let anio = Number.parseInt(matchNum[3], 10);
    if (anio < 100) anio += 2000;

    // En VE y AR el formato estándar es DD/MM/YYYY; si p2 > 12 y p1 <= 12 es MM/DD/YYYY (ej. Zelle US)
    const dia = p2 > 12 && p1 <= 12 ? p2 : p1;
    const mes = (p2 > 12 && p1 <= 12 ? p1 : p2) - 1;

    const hora = matchNum[4] !== undefined ? Number.parseInt(matchNum[4], 10) : 12;
    const min = matchNum[5] !== undefined ? Number.parseInt(matchNum[5], 10) : 0;
    const seg = matchNum[6] !== undefined ? Number.parseInt(matchNum[6], 10) : 0;

    if (dia >= 1 && dia <= 31 && mes >= 0 && mes <= 11) {
      const fecha = construirFechaRegional(anio, mes, dia, hora, min, seg, pais);
      if (fecha) return fecha;
    }
  }

  // 2. Formato largo español ("10 de diciembre de 2026")
  const regexLargoEs =
    /\b(\d{1,2})\s+de\s+([a-záéíóú]+)(?:\s+de|\s+del)?\s+(\d{4})(?:\s*(?:,|a\s+las|-)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?/i;
  const matchLargoEs = texto.match(regexLargoEs);
  if (matchLargoEs) {
    const dia = Number.parseInt(matchLargoEs[1], 10);
    const mes = MESES_ES_EN[matchLargoEs[2].toLowerCase()];
    const anio = Number.parseInt(matchLargoEs[3], 10);
    const hora = matchLargoEs[4] !== undefined ? Number.parseInt(matchLargoEs[4], 10) : 12;
    const min = matchLargoEs[5] !== undefined ? Number.parseInt(matchLargoEs[5], 10) : 0;
    const seg = matchLargoEs[6] !== undefined ? Number.parseInt(matchLargoEs[6], 10) : 0;

    if (mes !== undefined && dia >= 1 && dia <= 31) {
      const fecha = construirFechaRegional(anio, mes, dia, hora, min, seg, pais);
      if (fecha) return fecha;
    }
  }

  // 3. Formato largo inglés ("December 10, 2026")
  const regexLargoEn = /\b([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})\b/;
  const matchLargoEn = texto.match(regexLargoEn);
  if (matchLargoEn) {
    const mes = MESES_ES_EN[matchLargoEn[1].toLowerCase()];
    const dia = Number.parseInt(matchLargoEn[2], 10);
    const anio = Number.parseInt(matchLargoEn[3], 10);
    if (mes !== undefined && dia >= 1 && dia <= 31) {
      const fecha = construirFechaRegional(anio, mes, dia, 12, 0, 0, pais);
      if (fecha) return fecha;
    }
  }

  // 4. Timestamp ISO
  const regexIso = /\b(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2}))\b/;
  const matchIso = texto.match(regexIso);
  if (matchIso) {
    const fechaIso = new Date(matchIso[1]);
    if (!Number.isNaN(fechaIso.getTime())) return fechaIso;
  }

  if (fechaFallback) {
    const fallback = new Date(fechaFallback);
    if (!Number.isNaN(fallback.getTime())) return fallback;
  }

  return new Date();
}

/**
 * Parsea notificaciones bancarias por correo de Venezuela (Banesco, Mercantil, BDV, Provincial,
 * Bancamiga, BNC, Zelle), Argentina (Mercado Pago, Galicia, Santander, BBVA, Macro, Brubank, Ualá)
 * y formato Universal Internacional.
 *
 * @param {string} textoCorreo
 * @param {{ pais?: string, moneda?: string, asunto?: string, remitenteEmail?: string, fechaRecibido?: string | Date }} [configDojo]
 */
export function parsearNotificacionBancariaUniversal(textoCorreo, configDojo = {}) {
  if (!textoCorreo || typeof textoCorreo !== 'string' || !textoCorreo.trim()) {
    throw new Error('El texto del correo bancario está vacío o es inválido.');
  }

  const pais = configDojo.pais || 'VE';
  const monedaFallback = configDojo.moneda || (pais === 'AR' ? 'ARS' : 'USD');

  const textoLimpio = limpiarTextoCorreo(textoCorreo);
  const textoCombinado = configDojo.asunto ? `${configDojo.asunto}\n${textoLimpio}` : textoLimpio;

  const bancoOrigen = detectarBancoUniversal(textoCombinado, configDojo);
  const moneda = detectarMonedaCorreo(textoCombinado, monedaFallback);
  const monto = extraerMontoCorreoUniversal(textoCombinado);
  const remitenteCuitCuil = extraerDocumentoFiscalUniversal(textoCombinado);
  const remitenteNombre =
    extraerRemitenteNombreUniversal(textoCombinado) || 'Remitente sin identificar';
  const fechaAcreditacion = extraerFechaAcreditacionUniversal(
    textoCombinado,
    configDojo.fechaRecibido,
    pais
  );

  let numeroOperacion = extraerNumeroOperacionUniversal(textoCombinado);
  let numeroOperacionAutogenerado = false;

  if (!numeroOperacion) {
    const hash = crypto
      .createHash('sha256')
      .update(textoLimpio)
      .digest('hex')
      .slice(0, 14)
      .toUpperCase();
    numeroOperacion = `AUTO-${hash}`;
    numeroOperacionAutogenerado = true;
  }

  return {
    bancoOrigen,
    moneda,
    monto,
    numeroOperacion,
    numeroOperacionAutogenerado,
    remitenteNombre,
    remitenteCuitCuil,
    fechaAcreditacion,
    textoLimpio,
  };
}

// Alias retrocompatible
export const parsearNotificacionBancariaAR = parsearNotificacionBancariaUniversal;

/**
 * Normaliza un número de referencia u operación tolerando ceros a la izquierda, '#' o guiones.
 * Si una referencia larga termina en los mismos últimos >= 6 dígitos informados por el alumno
 * (muy común en Pago Móvil de Venezuela donde un banco muestra 12 dígitos y otro los últimos 6),
 * también permite comparación por sufijo en `coincidenNumerosReferencia`.
 */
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

  // En Pago Móvil (VE) es muy habitual que el alumno ingrese los últimos 6 dígitos de una referencia de 10-12 dígitos
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) {
    const menor = a.length < b.length ? a : b;
    const mayor = a.length < b.length ? b : a;
    if (menor.length >= 6 && mayor.endsWith(menor)) {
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
 * Evalúa si el remitente bancario coincide con el alumno o con alguno de sus Pagadores Alternativos
 * (Cédula/RIF en VE, DNI/CUIT en AR, Documento/ID Universal o Nombre normalizado).
 */
export function evaluarCoincidenciaIdentidad(movimiento, alumno) {
  const digitosRemitente = soloDigitos(movimiento.remitenteCuitCuil).replace(/^0+/, '');
  const digitosDocAlumno = soloDigitos(alumno.dni).replace(/^0+/, '');
  const titulares = Array.isArray(alumno.titularesAlternativos) ? alumno.titularesAlternativos : [];

  // 1. Coincidencia directa por Cédula / RIF / Documento (ej. V-18456789 === 18456789)
  if (digitosRemitente.length >= 5 && digitosDocAlumno.length >= 5) {
    if (digitosRemitente === digitosDocAlumno) {
      return {
        coincide: true,
        puntaje: 100,
        motivo: `Documento del remitente (${movimiento.remitenteCuitCuil}) coincide con el alumno`,
      };
    }
  }

  // 2. Coincidencia de DNI argentino (8 dígitos) embebido dentro de CUIT/CUIL (11 dígitos: XX-DDDDDDDD-X)
  const rawDigitsRem = soloDigitos(movimiento.remitenteCuitCuil);
  if (rawDigitsRem.length === 11 && digitosDocAlumno.length >= 7) {
    const dniEnCuit = rawDigitsRem.slice(2, 10).replace(/^0+/, '');
    if (dniEnCuit && dniEnCuit === digitosDocAlumno) {
      return {
        coincide: true,
        puntaje: 100,
        motivo: `CUIT/CUIL remitente (${movimiento.remitenteCuitCuil}) corresponde al DNI del alumno`,
      };
    }
  }

  // 3. Coincidencia por Cédula / RIF / CUIT / Teléfono Pago Móvil declarado en Pagadores Alternativos
  if (digitosRemitente.length >= 5) {
    for (const titular of titulares) {
      const rawTitular = soloDigitos(titular);
      const digitosTitular = rawTitular.replace(/^0+/, '');
      if (!digitosTitular || digitosTitular.length < 5) continue;

      if (digitosTitular === digitosRemitente || rawTitular === rawDigitsRem) {
        return {
          coincide: true,
          puntaje: 100,
          motivo: `Documento del remitente coincide con pagador alternativo (${titular})`,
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

  // 4. Coincidencia normalizada / parcial por tokens de nombre contra Alumno y Pagadores Alternativos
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

/**
 * Cruza automáticamente los MovimientoBancario pendientes de un dojo contra ComprobanteAlumno
 * y Cuota abiertas aplicando Regla A (Número de Referencia + Monto) y Regla B (Monto + Identidad)
 * para cualquier país y moneda configurada en el dojo.
 */
export async function conciliarPagos(dojoId, opciones = {}) {
  const ahora = opciones.fechaReferencia ? new Date(opciones.fechaReferencia) : new Date();

  const [dojo, movimientosPendientes, comprobantesPendientes, cuotasAbiertas] = await Promise.all([
    prisma.dojo.findUnique({ where: { id: dojoId } }),
    prisma.movimientoBancario.findMany({
      where: { dojoId, conciliado: false },
      orderBy: { fechaAcreditacion: 'asc' },
    }),
    prisma.comprobanteAlumno.findMany({
      where: {
        dojoId,
        estadoValidacion: { in: ['PENDIENTE_BANCO', 'DISCREPANCIA'] },
      },
      include: {
        alumno: true,
        cuota: true,
      },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.cuota.findMany({
      where: {
        dojoId,
        estado: { in: ['PENDIENTE', 'EN_REVISION', 'VENCIDA'] },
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

  const monedaDojo = dojo?.moneda || 'USD';
  const toleranciaReglaA = ['USD', 'EUR'].includes(monedaDojo) ? 0.5 : 1.0;

  const cuotasConciliadasIds = new Set();
  const comprobantesUsadosIds = new Set();
  const conciliacionesRealizadas = [];
  const discrepanciasDetectadas = [];

  for (const mov of movimientosPendientes) {
    const idOpMovNorm = normalizarNumeroOperacion(mov.numeroOperacion);
    const esIdAutogenerado = mov.numeroOperacion.startsWith('AUTO-');

    let matchSeleccionado = null;

    // =========================================================================
    // REGLA A: Número de Referencia / Operación + Monto (con tolerancia)
    // =========================================================================
    if (idOpMovNorm && !esIdAutogenerado) {
      for (const comp of comprobantesPendientes) {
        if (comprobantesUsadosIds.has(comp.id)) continue;
        if (!comp.cuota || cuotasConciliadasIds.has(comp.cuotaId)) continue;
        if (comp.cuota.estado === 'PAGADA') continue;

        if (!coincidenNumerosReferencia(mov.numeroOperacion, comp.numeroOperacionDetectado)) {
          continue;
        }

        const diffConComprobante = diferenciaMonto(mov.monto, comp.montoDetectado);
        const diffConCuota = diferenciaMonto(mov.monto, comp.cuota.montoEsperado);

        if (diffConComprobante <= toleranciaReglaA && diffConCuota <= toleranciaReglaA) {
          matchSeleccionado = {
            regla: 'REGLA_A_ID_OPERACION',
            motivo: `Referencia coincidente (${mov.numeroOperacion}) con diferencia de ${diffConComprobante.toFixed(2)} ${monedaDojo}`,
            cuota: comp.cuota,
            alumno: comp.alumno,
            comprobante: comp,
          };
          break;
        } else {
          if (comp.estadoValidacion !== 'DISCREPANCIA') {
            await prisma.comprobanteAlumno.update({
              where: { id: comp.id },
              data: { estadoValidacion: 'DISCREPANCIA' },
            });
            comp.estadoValidacion = 'DISCREPANCIA';
          }
          discrepanciasDetectadas.push({
            comprobanteId: comp.id,
            movimientoId: mov.id,
            alumnoNombre: comp.alumno.nombreCompleto,
            numeroOperacion: mov.numeroOperacion,
            montoBanco: Number(mov.monto),
            montoDeclarado: Number(comp.montoDetectado),
            montoCuotaEsperado: Number(comp.cuota.montoEsperado),
          });
        }
      }
    }

    // =========================================================================
    // REGLA B: Monto Exacto + Nombre / Documento del Alumno o Pagador Alternativo (72 hs)
    // =========================================================================
    if (!matchSeleccionado) {
      const candidatosReglaB = [];

      for (const cuota of cuotasAbiertas) {
        if (cuotasConciliadasIds.has(cuota.id)) continue;
        if (!cuota.alumno?.activo) continue;

        if (diferenciaMonto(mov.monto, cuota.montoEsperado) !== 0) {
          continue;
        }

        const evalIdentidad = evaluarCoincidenciaIdentidad(mov, cuota.alumno);
        if (!evalIdentidad.coincide) {
          continue;
        }

        const comprobanteAsociado =
          comprobantesPendientes.find(
            (c) => c.cuotaId === cuota.id && !comprobantesUsadosIds.has(c.id)
          ) || null;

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
            motivo: `${mejor.motivo} + monto exacto (${Number(mov.monto).toFixed(2)} ${monedaDojo}) dentro de 72h`,
            cuota: mejor.cuota,
            alumno: mejor.alumno,
            comprobante: mejor.comprobante,
          };
        }
      }
    }

    // =========================================================================
    // PERSISTIR CONCILIACIÓN EN TRANSACCIÓN ATÓMICA
    // =========================================================================
    if (matchSeleccionado) {
      const { cuota, alumno, comprobante, regla, motivo } = matchSeleccionado;

      await prisma.$transaction(async (tx) => {
        await tx.movimientoBancario.update({
          where: { id: mov.id },
          data: {
            conciliado: true,
            cuotaId: cuota.id,
          },
        });

        await tx.cuota.update({
          where: { id: cuota.id },
          data: {
            estado: 'PAGADA',
            fechaPago: mov.fechaAcreditacion,
          },
        });

        if (comprobante) {
          await tx.comprobanteAlumno.update({
            where: { id: comprobante.id },
            data: {
              estadoValidacion: 'CONCILIADO_AUTO',
            },
          });
        } else {
          await tx.comprobanteAlumno.updateMany({
            where: {
              cuotaId: cuota.id,
              estadoValidacion: 'PENDIENTE_BANCO',
            },
            data: {
              estadoValidacion: 'CONCILIADO_AUTO',
            },
          });
        }
      });

      cuotasConciliadasIds.add(cuota.id);
      if (comprobante) {
        comprobantesUsadosIds.add(comprobante.id);
      }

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
