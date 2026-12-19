import crypto from 'node:crypto';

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

export function parsearMontoUniversal(valorRaw) {
  if (typeof valorRaw === 'number' && Number.isFinite(valorRaw)) {
    return Math.round(valorRaw * 100) / 100;
  }
  if (!valorRaw || typeof valorRaw !== 'string') return null;

  let limpio = valorRaw
    .replace(
      /(?:Bs\.?\s*D?\.?|Bs\.?\s*S?\.?|VES|Bol[ií]vares|ARS|AR\$|USDT|USD|US\$|U\$S|EUR|€|\$|\s)/gi,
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
      // Formato VE / AR: 1.500,00 o 35.000,00
      limpio = limpio.replace(/\./g, '').replace(',', '.');
    } else {
      // Formato Zelle / US: 1,500.00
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
      limpio = `${partes[0]}${partes[1]}`;
    }
  }

  const numero = Number.parseFloat(limpio);
  if (!Number.isFinite(numero) || numero <= 0) return null;

  return Math.round(numero * 100) / 100;
}

export function extraerMontoCorreoUniversal(texto) {
  const numPattern =
    '([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,][0-9]{1,2})?|[0-9]{1,9}(?:[.,][0-9]{1,2})?)';
  const monedaPrefix =
    '(?:Bs\\.?\\s*D?\\.?|Bs\\.?\\s*S?\\.?|VES|USDT|USD|US\\$|U\\$S|ARS|AR\\$|EUR|€|\\$)';

  const patrones = [
    new RegExp(
      `(?:monto(?:\\s+acreditado|\\s+recibido|\\s+de\\s+la\\s+operaci[oó]n)?|importe(?:\\s+total|\\s+acreditado)?|amount|total(?:\\s+received|\\s+recibido)?|valor|acreditamos|recibiste|received|sent\\s+you|te\\s+transfirieron|te\\s+enviaron)\\s*(?:un\\s+pago(?:\\s+m[oó]vil)?\\s+(?:por|de)\\s*|una\\s+transferencia\\s+(?:por|de)\\s*)?[:=]?\\s*${monedaPrefix}\\s*${numPattern}`,
      'i'
    ),
    new RegExp(
      `(?:monto(?:\\s+acreditado)?|importe(?:\\s+acreditado)?|amount|total|valor|received|recibiste)\\s*[:=]?\\s*${numPattern}\\s*(?:Bs\\.?|VES|Bol[ií]vares|USDT|USD|ARS|EUR|pesos|d[oó]lares)\\b`,
      'i'
    ),
    new RegExp(
      `(?:monto(?:\\s+acreditado)?|importe(?:\\s+acreditado)?|amount|total|valor)\\s*[:=]\\s*${numPattern}\\s*(?:Bs\\.?|VES|Bol[ií]vares|USDT|USD|ARS|EUR|pesos|d[oó]lares)?`,
      'i'
    ),
    new RegExp(`${monedaPrefix}\\s*${numPattern}`, 'i'),
    new RegExp(`${numPattern}\\s*(?:Bs\\.?|VES|USDT|USD|ARS|EUR)\\b`, 'i'),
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

export function extraerNumeroOperacionUniversal(texto) {
  const patrones = [
    /(?:n[úu]mero|nro\.?|n[°º]|id|c[óo]digo|num\.?)?\s*(?:de\s+)?(?:referencia|operaci[óo]n|comprobante|transacci[óo]n|transferencia|movimiento|confirmaci[óo]n|coelsa|order(?:\s+id|\s+number)?|payment(?:\s+id)?|transaction(?:\s+id)?|confirmation(?:\s+number|\s+code)?|reference(?:\s+number|\s+id)?|receipt(?:\s+id)?)\s*[:#°º=-]\s*#?\s*([A-Z0-9][A-Z0-9-]{3,35})/gi,
    /\b(?:ref\.?|referencia|operaci[óo]n|comprobante|transacci[óo]n|confirmaci[óo]n|order\s+id|tx\s*id)\s*(?:nro\.?|n[°º]|#|:|-)\s*#?\s*([A-Z0-9][A-Z0-9-]{3,35})/gi,
    /\boperaci[óo]n\s+#([0-9]{4,25})\b/gi,
  ];

  for (const patron of patrones) {
    let match;
    while ((match = patron.exec(texto)) !== null) {
      if (match?.[1]) {
        const candidato = match[1].trim();
        const esCedulaRif = /^[VEJPG]-?\d{5,9}(?:-\d)?$/i.test(candidato);
        if (!esCedulaRif && (/\d/.test(candidato) || candidato.length >= 8)) {
          return candidato;
        }
      }
    }
  }

  return null;
}

export function generarReferenciaFallback(textoLimpio) {
  const hash = crypto
    .createHash('sha256')
    .update(textoLimpio)
    .digest('hex')
    .slice(0, 14)
    .toUpperCase();
  return `AUTO-${hash}`;
}

function limpiarNombreExtraido(nombreRaw) {
  if (!nombreRaw) return '';

  return nombreRaw
    .replace(/\((?:cuit|cuil|dni|c[eé]dula|ci|rif|id)[^)]*\)/gi, '')
    .replace(
      /\b(?:cuit|cuil|dni|c[eé]dula|rif|cbu|cvu|alias|banco|cuenta|tel[eé]fono|celular|referencia|ref)\b.*$/i,
      ''
    )
    .replace(/\s+(?:por|de|for)\s+(?:Bs\.?|VES|USD|US\$|ARS|AR\$|EUR|€|\$)\s*[0-9.,]+.*$/i, '')
    .replace(/\s+sent\s+you.*$/i, '')
    .replace(/^[\s:,-]+|[\s:.,;-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function esIdentificadorFiscalONumero(texto = '') {
  const t = texto.trim();
  if (!t) return true;
  if (/^[VEJPG][-\s.]?\d{5,9}(?:[-\s.]?\d)?$/i.test(t)) return true;
  if (/^\d{2}[-\s.]?\d{7,8}[-\s.]?\d$/.test(t)) return true;
  if (!/[A-ZÁÉÍÓÚÑa-záéíóúñ]{2,}/.test(t)) return true;
  return false;
}

export function extraerRemitenteNombreUniversal(texto) {
  const patronesEtiquetados = [
    /(?<!(?:cuit|cuil|dni|c[eé]dula|rif|documento|id)\s+(?:del\s+|de\s+)?)(?:nombre\s+(?:y\s+apellido\s+)?del\s+(?:ordenante|remitente|pagador|cliente)|cliente\s+origen|titular\s+(?:de\s+)?origen|beneficiario\s+origen|cuenta\s+origen\s+titular|ordenante|remitente|enviado\s+por|transferido\s+por|pagador|sent\s+by|sender(?:\s+name)?|payer)\s*[:=-]\s*([^\n\r|;]{3,70})/gi,
    /(?:^|\n)\s*(?:de|from|origen)\s*:\s*([A-ZÁÉÍÓÚÑa-záéíóúñ][A-ZÁÉÍÓÚÑa-záéíóúñ\s.,'-]{2,65})(?=\n|$|\s+(?:cuit|cuil|c[eé]dula|rif|cbu|cvu|banco|tel))/gim,
  ];

  const nombresBancosExcluidos =
    /^(mercado\s*pago|banco|santander|galicia|bbva|provincial|macro|brubank|ual[aá]|banesco|mercantil|bdv|bancamiga|bnc|banplus|zelle)$/i;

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
    /(?:^|\n)[ \t]*([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑa-záéíóúñ.'-]+(?:[ \t]+[A-ZÁÉÍÓÚÑa-záéíóúñ.'-]+){1,4})[ \t]+sent[ \t]+you[ \t]+(?:\$|USD|US\$|USDT|money|[0-9])/im,
    /(?:^|\n)[ \t]*([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑa-záéíóúñ.'-]+(?:[ \t]+[A-ZÁÉÍÓÚÑa-záéíóúñ.'-]{2,}){1,4})[ \t]+te[ \t]+(?:transfiri[óo]|envi[óo]|pag[óo])[ \t]+(?:dinero|una[ \t]+transferencia|un[ \t]+pago|\$|Bs|USD|USDT|ARS)/im,
    /zelle(?:[ \t]+payment)?[ \t]+from[ \t]+([A-ZÁÉÍÓÚÑa-záéíóúñ][A-ZÁÉÍÓÚÑa-záéíóúñ \t.,'-]{2,60}?)(?=[ \t]+(?:for|of|\$|USD|on)|[\n\r.]|$)/i,
    /recibiste[ \t]+(?:una[ \t]+|un[ \t]+)?(?:transferencia|pago[ \t]+m[oó]vil|pago(?:[ \t]+con[ \t]+zelle)?|dinero)[ \t]+de[ \t]+([A-ZÁÉÍÓÚÑa-záéíóúñ][A-ZÁÉÍÓÚÑa-záéíóúñ \t.,'-]{2,60}?)(?=[ \t]+(?:por|de[ \t]+\$|de[ \t]+Bs|de[ \t]+USD|de[ \t]+USDT|de[ \t]+ARS|Bs\.?|\$|con[ \t]+cuit|cuit|cuil|c[eé]dula|rif|el[ \t]+\d|en[ \t]+tu)|[\n\r.]|$)/i,
    /pago[ \t]+m[oó]vil[ \t]+(?:recibido[ \t]+)?de[ \t]*[:=-]?[ \t]*([A-ZÁÉÍÓÚÑa-záéíóúñ][A-ZÁÉÍÓÚÑa-záéíóúñ \t.,'-]{2,60}?)(?=[ \t]+(?:por|Bs\.?|\$|c[eé]dula|rif|tel)|[\n\r.]|$)/i,
    /te[ \t]+(?:transfiri[óo]|envi[óo](?:[ \t]+dinero)?|pag[óo])[ \t]+(?!dinero\b|una\b|un\b|plata\b|fondos\b|a\b)([A-ZÁÉÍÓÚÑa-záéíóúñ][A-ZÁÉÍÓÚÑa-záéíóúñ \t.,'-]{2,60}?)(?=[ \t]+(?:por|\$|Bs\.?|USD|USDT|ARS|cuit|c[eé]dula)|[\n\r.]|$)/i,
  ];

  for (const patron of patronesConversacionales) {
    const match = texto.match(patron);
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

  return null;
}

function construirFechaRegional(anio, mesIndex, dia, hora = 12, minuto = 0, segundo = 0, pais = 'VE') {
  const offset = String(pais).toUpperCase() === 'AR' ? '-03:00' : '-04:00';
  const yyyy = String(anio).padStart(4, '0');
  const mm = String(mesIndex + 1).padStart(2, '0');
  const dd = String(dia).padStart(2, '0');
  const hh = String(hora).padStart(2, '0');
  const mi = String(minuto).padStart(2, '0');
  const ss = String(segundo).padStart(2, '0');
  const fecha = new Date(`${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}${offset}`);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

export function extraerFechaAcreditacionUniversal(texto, fechaFallback, pais = 'VE') {
  const regexNumerico =
    /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s*(?:,|a\s+las|at|-)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:hs\.?|horas|am|pm)?)?\b/i;
  const matchNum = texto.match(regexNumerico);
  if (matchNum) {
    const p1 = Number.parseInt(matchNum[1], 10);
    const p2 = Number.parseInt(matchNum[2], 10);
    let anio = Number.parseInt(matchNum[3], 10);
    if (anio < 100) anio += 2000;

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
