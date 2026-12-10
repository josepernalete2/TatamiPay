import crypto from 'node:crypto';
import prisma from '../lib/prisma.js';

const VENTANA_72_HORAS_MS = 72 * 60 * 60 * 1000;
const TOLERANCIA_REGLA_A_ARS = 1.0;

const MESES_ES = {
  enero: 0,
  ene: 0,
  febrero: 1,
  feb: 1,
  marzo: 2,
  mar: 2,
  abril: 3,
  abr: 3,
  mayo: 4,
  may: 4,
  junio: 5,
  jun: 5,
  julio: 6,
  jul: 6,
  agosto: 7,
  ago: 7,
  septiembre: 8,
  setiembre: 8,
  sep: 8,
  set: 8,
  octubre: 9,
  oct: 9,
  noviembre: 10,
  nov: 10,
  diciembre: 11,
  dic: 11,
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
  'cuit',
  'cuil',
  'dni',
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
 * Convierte un string monetario en formato argentino ("$ 35.000,00", "35.000", "35000,50", "35000")
 * a número decimal con precisión de centavos.
 * @param {string | number} valorRaw
 * @returns {number | null}
 */
export function parsearMontoFormatoAR(valorRaw) {
  if (typeof valorRaw === 'number' && Number.isFinite(valorRaw)) {
    return Math.round(valorRaw * 100) / 100;
  }
  if (!valorRaw || typeof valorRaw !== 'string') return null;

  let limpio = valorRaw
    .replace(/(?:ARS|AR\$|USD|U\$S|\$|\s)/gi, '')
    .replace(/[^0-9.,-]/g, '')
    .trim();

  if (!limpio) return null;

  const tienePunto = limpio.includes('.');
  const tieneComa = limpio.includes(',');

  if (tienePunto && tieneComa) {
    const ultimaComa = limpio.lastIndexOf(',');
    const ultimoPunto = limpio.lastIndexOf('.');
    if (ultimaComa > ultimoPunto) {
      // Formato argentino clásico: 35.000,00
      limpio = limpio.replace(/\./g, '').replace(',', '.');
    } else {
      // Formato anglosajón eventual: 35,000.00
      limpio = limpio.replace(/,/g, '');
    }
  } else if (tieneComa) {
    // Ej: "35000,00" o "35000,5" vs "35,000"
    const partes = limpio.split(',');
    if (partes.length === 2 && partes[1].length <= 2) {
      limpio = `${partes[0]}.${partes[1]}`;
    } else {
      limpio = limpio.replace(/,/g, '');
    }
  } else if (tienePunto) {
    // Ej: "35.000" o "1.250.000" (miles en AR) vs "35000.50" (centavos con punto)
    const partes = limpio.split('.');
    if (partes.length > 2) {
      limpio = limpio.replace(/\./g, '');
    } else if (partes.length === 2) {
      if (partes[1].length === 3) {
        // En pesos argentinos un punto seguido de 3 dígitos es separador de miles ($ 35.000)
        limpio = `${partes[0]}${partes[1]}`;
      }
      // Si tiene 1 o 2 dígitos tras el punto ("35000.50"), se conserva como decimal
    }
  }

  const numero = Number.parseFloat(limpio);
  if (!Number.isFinite(numero) || numero <= 0) return null;

  return Math.round(numero * 100) / 100;
}

/**
 * Detecta la entidad bancaria o billetera virtual argentina emisora del correo.
 * @param {string} texto
 * @param {{ asunto?: string, remitenteEmail?: string }} metadata
 * @returns {string}
 */
export function detectarBancoOrigenAR(texto, metadata = {}) {
  const fuente = `${metadata.remitenteEmail || ''} ${metadata.asunto || ''} ${texto}`.toLowerCase();

  const bancos = [
    { nombre: 'Mercado Pago', regex: /\b(mercado\s*pago|mercadopago|mp\s+transferencia|cvu\s*00000031)/i },
    { nombre: 'Banco Galicia', regex: /\b(banco\s*galicia|galicia|online\s*banking\s*galicia)/i },
    { nombre: 'Santander', regex: /\b(santander|banco\s*santander|santander\s*r[ií]o)/i },
    { nombre: 'BBVA', regex: /\b(bbva|bbva\s*franc[eé]s|banco\s*franc[eé]s)/i },
    { nombre: 'Banco Macro', regex: /\b(banco\s*macro|macro\s*online|\bmacro\b)/i },
    { nombre: 'Brubank', regex: /\b(brubank)/i },
    { nombre: 'Ualá', regex: /\b(ual[aá]|uala\s*bis)/i },
    { nombre: 'Naranja X', regex: /\b(naranja\s*x)/i },
    { nombre: 'Banco Nación', regex: /\b(banco\s*naci[oó]n|bna\+|\bbna\b)/i },
    { nombre: 'Banco Provincia', regex: /\b(banco\s*provincia|cuenta\s*dni)/i },
  ];

  for (const banco of bancos) {
    if (banco.regex.test(fuente)) {
      return banco.nombre;
    }
  }

  return 'Transferencia Bancaria AR';
}

/**
 * Extrae y normaliza un CUIT/CUIL argentino en formato XX-XXXXXXXX-X, evitando colisionar con CBUs/CVUs de 22 dígitos.
 * @param {string} texto
 * @returns {string | null}
 */
export function extraerCuitCuilAR(texto) {
  if (!texto) return null;

  // Priorizar CUIT/CUIL etiquetado explícitamente como del remitente/ordenante
  const regexContextual =
    /(?:cuit|cuil|cuit\/cuil|identificaci[oó]n(?:\s+tributaria)?)(?:\s+del\s+(?:ordenante|remitente|origen))?\s*[:#-]?\s*(?<!\d)(20|23|24|27|30|33|34)[-\s.]?(\d{8})[-\s.]?(\d)(?!\d)/i;
  const matchContextual = texto.match(regexContextual);
  if (matchContextual) {
    return `${matchContextual[1]}-${matchContextual[2]}-${matchContextual[3]}`;
  }

  // Fallback general asegurando que no forme parte de un CBU/CVU largo
  const regexGeneral = /(?<![\d-])(20|23|24|27|30|33|34)[-\s]?(\d{8})[-\s]?(\d)(?![\d-])/g;
  const matchGeneral = regexGeneral.exec(texto);
  if (matchGeneral) {
    return `${matchGeneral[1]}-${matchGeneral[2]}-${matchGeneral[3]}`;
  }

  return null;
}

/**
 * Extrae el monto acreditado en ARS desde el cuerpo del correo bancario.
 * @param {string} texto
 * @returns {number | null}
 */
function extraerMontoCorreoAR(texto) {
  const patrones = [
    // 1. Etiquetas explícitas seguidas de símbolo $ o ARS
    /(?:monto(?:\s+acreditado|\s+recibido)?|importe(?:\s+total)?|valor|total\s+recibido|acreditamos|recibiste|te\s+transfirieron|te\s+enviaron)\s*(?:una\s+transferencia\s+(?:por|de)\s*)?[:=]?\s*(?:AR\$|ARS|\$)\s*([0-9]{1,3}(?:\.[0-9]{3})+(?:,[0-9]{1,2})?|[0-9]+(?:[.,][0-9]{1,2})?)/i,
    // 2. Símbolo $ o ARS directo con formato moneda
    /(?:AR\$|ARS|\$)\s*([0-9]{1,3}(?:\.[0-9]{3})+(?:,[0-9]{1,2})?|[0-9]{3,9}(?:,[0-9]{1,2})?)/i,
    // 3. Etiquetas explícitas sin símbolo $ ("Importe: 35.000,00" o "Monto: 35000 pesos")
    /(?:monto(?:\s+acreditado)?|importe)\s*[:=]\s*([0-9]{1,3}(?:\.[0-9]{3})+(?:,[0-9]{1,2})?|[0-9]{3,9}(?:,[0-9]{1,2})?)(?:\s*(?:pesos|ars))?/i,
  ];

  for (const patron of patrones) {
    const match = texto.match(patron);
    if (match?.[1]) {
      const monto = parsearMontoFormatoAR(match[1]);
      if (monto !== null && monto > 0) {
        return monto;
      }
    }
  }

  return null;
}

/**
 * Extrae el número de operación / comprobante / ID COELSA del correo.
 * @param {string} texto
 * @returns {string | null}
 */
function extraerNumeroOperacionAR(texto) {
  const patrones = [
    // "Número de operación: 84920193847", "Nro. de comprobante: 00391827", "ID de transferencia: UAL-99281", "Código COELSA: ..."
    /(?:n[úu]mero|nro\.?|n[°º]|id|c[óo]digo)\s*(?:de\s+)?(?:operaci[óo]n|comprobante|transacci[óo]n|transferencia|movimiento|referencia|identificaci[óo]n|coelsa)\s*[:#°º-]?\s*([A-Z0-9][A-Z0-9-]{4,35})/i,
    // "Operación #84920193847", "Comprobante N° 48291038", "Operación: 99382716"
    /(?:operaci[óo]n|comprobante|transacci[óo]n|referencia|coelsa(?:\s+id)?)\s*(?:nro\.?|n[úu]mero|n[°º]|#|:)\s*#?\s*([A-Z0-9][A-Z0-9-]{4,35})/i,
    // "#84920193847" aislado típico de resúmenes de Mercado Pago
    /\boperaci[óo]n\s+#([0-9]{6,25})\b/i,
  ];

  for (const patron of patrones) {
    const match = texto.match(patron);
    if (match?.[1]) {
      return match[1].trim();
    }
  }

  return null;
}

/**
 * Limpia ruido alrededor del nombre extraído del remitente.
 * @param {string} nombreRaw
 * @returns {string}
 */
function limpiarNombreExtraido(nombreRaw) {
  if (!nombreRaw) return '';

  return nombreRaw
    .replace(/\((?:cuit|cuil|dni)[^)]*\)/gi, '')
    .replace(/\b(?:cuit|cuil|dni|cbu|cvu|alias|banco|cuenta)\b.*$/i, '')
    .replace(/\s+(?:por|de)\s+(?:AR\$|ARS|\$)\s*[0-9.,]+.*$/i, '')
    .replace(/^[\s:,-]+|[\s:.,;-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extrae el nombre completo del remitente / ordenante de notificaciones de MP, Galicia, Santander, BBVA, Macro, Brubank y Ualá.
 * @param {string} texto
 * @returns {string | null}
 */
function extraerRemitenteNombreAR(texto) {
  const patronesEtiquetados = [
    /(?:nombre\s+(?:y\s+apellido\s+)?del\s+(?:ordenante|remitente)|titular\s+(?:de\s+)?origen|cuenta\s+origen\s+titular|ordenante|remitente|enviado\s+por|transferido\s+por|pagador)\s*[:=-]\s*([^\n\r|;]{3,70})/i,
    /(?:^|\n)\s*(?:de|origen)\s*:\s*([A-ZÁÉÍÓÚÑa-záéíóúñ][A-ZÁÉÍÓÚÑa-záéíóúñ\s.,']{2,65})(?=\n|$|\s+(?:cuit|cuil|cbu|cvu|banco))/im,
  ];

  for (const patron of patronesEtiquetados) {
    const match = texto.match(patron);
    if (match?.[1]) {
      const limpio = limpiarNombreExtraido(match[1]);
      if (limpio.length >= 3 && !/^(mercado\s*pago|banco|santander|galicia|bbva|macro|brubank|ual[aá])$/i.test(limpio)) {
        return limpio;
      }
    }
  }

  const patronesConversacionales = [
    // Mercado Pago / Brubank / Ualá: "Recibiste una transferencia de Juan Ignacio Pérez por $ 35.000,00"
    /recibiste\s+(?:una\s+)?(?:transferencia|dinero|un\s+pago)\s+de\s+([A-ZÁÉÍÓÚÑa-záéíóúñ][A-ZÁÉÍÓÚÑa-záéíóúñ\s.,']{2,60}?)(?=\s+(?:por|de\s+\$|de\s+ARS|\$|con\s+cuit|cuit|cuil|el\s+\d|en\s+tu\s+cuenta|\n|\r|\.|$))/i,
    // Ualá / Brubank: "Te transfirió María Laura Gómez"
    /te\s+(?:transfiri[óo]|envi[óo](?:\s+dinero)?)\s+([A-ZÁÉÍÓÚÑa-záéíóúñ][A-ZÁÉÍÓÚÑa-záéíóúñ\s.,']{2,60}?)(?=\s+(?:por|\$|ARS|cuit|cuil|el\s+\d|\n|\r|\.|$))/i,
    // "Juan Ignacio Pérez te transfirió $ 35.000" / "Juan Pérez te envió dinero"
    /(?:^|\n)\s*([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑa-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑa-záéíóúñ]{2,}){1,4})\s+te\s+(?:transfiri[óo]|envi[óo])\s+(?:dinero|una\s+transferencia|un\s+pago|\$|ARS)/im,
  ];

  for (const patron of patronesConversacionales) {
    const match = texto.match(patron);
    if (match?.[1]) {
      const limpio = limpiarNombreExtraido(match[1]);
      if (limpio.length >= 3) {
        return limpio;
      }
    }
  }

  return null;
}

/**
 * Construye una fecha con huso horario de Argentina (UTC-3).
 */
function construirFechaAR(anio, mesIndex, dia, hora = 12, minuto = 0, segundo = 0) {
  const yyyy = String(anio).padStart(4, '0');
  const mm = String(mesIndex + 1).padStart(2, '0');
  const dd = String(dia).padStart(2, '0');
  const hh = String(hora).padStart(2, '0');
  const mi = String(minuto).padStart(2, '0');
  const ss = String(segundo).padStart(2, '0');
  const fecha = new Date(`${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}-03:00`);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

/**
 * Extrae fecha y hora de acreditación en formatos habituales de bancos argentinos.
 * @param {string} texto
 * @param {Date | string} [fechaFallback]
 * @returns {Date}
 */
function extraerFechaAcreditacionAR(texto, fechaFallback) {
  // 1. Formato numérico argentino: DD/MM/YYYY [a las] HH:mm[:ss] [hs]
  const regexNumerico =
    /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s*(?:,|a\s+las|-)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:hs\.?|horas)?)?\b/i;
  const matchNum = texto.match(regexNumerico);
  if (matchNum) {
    const dia = Number.parseInt(matchNum[1], 10);
    const mes = Number.parseInt(matchNum[2], 10) - 1;
    let anio = Number.parseInt(matchNum[3], 10);
    if (anio < 100) anio += 2000;
    const hora = matchNum[4] !== undefined ? Number.parseInt(matchNum[4], 10) : 12;
    const min = matchNum[5] !== undefined ? Number.parseInt(matchNum[5], 10) : 0;
    const seg = matchNum[6] !== undefined ? Number.parseInt(matchNum[6], 10) : 0;

    if (dia >= 1 && dia <= 31 && mes >= 0 && mes <= 11) {
      const fecha = construirFechaAR(anio, mes, dia, hora, min, seg);
      if (fecha) return fecha;
    }
  }

  // 2. Formato en español: "10 de diciembre de 2026 a las 18:45 hs"
  const regexLargo =
    /\b(\d{1,2})\s+de\s+([a-záéíóú]+)(?:\s+de|\s+del)?\s+(\d{4})(?:\s*(?:,|a\s+las|-)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?/i;
  const matchLargo = texto.match(regexLargo);
  if (matchLargo) {
    const dia = Number.parseInt(matchLargo[1], 10);
    const nombreMes = matchLargo[2].toLowerCase();
    const mes = MESES_ES[nombreMes];
    const anio = Number.parseInt(matchLargo[3], 10);
    const hora = matchLargo[4] !== undefined ? Number.parseInt(matchLargo[4], 10) : 12;
    const min = matchLargo[5] !== undefined ? Number.parseInt(matchLargo[5], 10) : 0;
    const seg = matchLargo[6] !== undefined ? Number.parseInt(matchLargo[6], 10) : 0;

    if (mes !== undefined && dia >= 1 && dia <= 31) {
      const fecha = construirFechaAR(anio, mes, dia, hora, min, seg);
      if (fecha) return fecha;
    }
  }

  // 3. Timestamp ISO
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
 * Parsea el cuerpo de una notificación bancaria por email en Argentina (Mercado Pago, Galicia,
 * Santander, BBVA, Macro, Brubank, Ualá, etc.) y devuelve los campos estructurados.
 *
 * @param {string} textoCorreo
 * @param {{ asunto?: string, remitenteEmail?: string, fechaRecibido?: string | Date }} [metadata]
 */
export function parsearNotificacionBancariaAR(textoCorreo, metadata = {}) {
  if (!textoCorreo || typeof textoCorreo !== 'string' || !textoCorreo.trim()) {
    throw new Error('El texto del correo bancario está vacío o es inválido.');
  }

  const textoLimpio = limpiarTextoCorreo(textoCorreo);
  const textoCombinado = metadata.asunto ? `${metadata.asunto}\n${textoLimpio}` : textoLimpio;

  const bancoOrigen = detectarBancoOrigenAR(textoCombinado, metadata);
  const monto = extraerMontoCorreoAR(textoCombinado);
  const remitenteCuitCuil = extraerCuitCuilAR(textoCombinado);
  const remitenteNombre = extraerRemitenteNombreAR(textoCombinado) || 'Remitente sin identificar';
  const fechaAcreditacion = extraerFechaAcreditacionAR(textoCombinado, metadata.fechaRecibido);

  let numeroOperacion = extraerNumeroOperacionAR(textoCombinado);
  let numeroOperacionAutogenerado = false;

  if (!numeroOperacion) {
    // Hash determinístico del correo limpio para evitar duplicados si el banco omitió el ID visible
    const hash = crypto.createHash('sha256').update(textoLimpio).digest('hex').slice(0, 14).toUpperCase();
    numeroOperacion = `AUTO-${hash}`;
    numeroOperacionAutogenerado = true;
  }

  return {
    bancoOrigen,
    monto,
    numeroOperacion,
    numeroOperacionAutogenerado,
    remitenteNombre,
    remitenteCuitCuil,
    fechaAcreditacion,
    textoLimpio,
  };
}

/**
 * Normaliza un número de operación para cruce exacto tolerando ceros a la izquierda, '#' o guiones.
 * @param {string | null | undefined} idOp
 * @returns {string}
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

/**
 * Normaliza un nombre propio quitando tildes, puntuación y pasando a minúsculas.
 * @param {string | null | undefined} texto
 * @returns {string}
 */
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

/**
 * Extrae tokens significativos de un nombre (ignorando preposiciones/stopwords).
 * @param {string} texto
 * @returns {string[]}
 */
function tokenizarNombre(texto) {
  const normalizado = normalizarTextoIdentidad(texto);
  if (!normalizado) return [];
  return normalizado
    .split(' ')
    .filter((token) => token.length >= 2 && !STOPWORDS_NOMBRES.has(token) && !/^\d+$/.test(token));
}

/**
 * Extrae únicamente dígitos para comparar CUIT/CUIL/DNI sin importar guiones o puntos.
 * @param {string | null | undefined} valor
 * @returns {string}
 */
function soloDigitos(valor) {
  if (!valor) return '';
  return String(valor).replace(/\D/g, '');
}

/**
 * Evalúa si los datos del remitente bancario coinciden con la identidad del alumno o alguno de
 * sus titularesAlternativos (nombres de padres/pareja o CUIT/CUIL).
 *
 * @param {{ remitenteNombre: string, remitenteCuitCuil?: string | null }} movimiento
 * @param {{ nombreCompleto: string, dni: string, titularesAlternativos?: string[] }} alumno
 * @returns {{ coincide: boolean, puntaje: number, motivo: string | null }}
 */
export function evaluarCoincidenciaIdentidad(movimiento, alumno) {
  const digitosCuitRemitente = soloDigitos(movimiento.remitenteCuitCuil);
  const digitosDniAlumno = soloDigitos(alumno.dni);

  // 1. Coincidencia fuerte por DNI del alumno contenido dentro del CUIT/CUIL del remitente (XX-DDDDDDDD-X)
  if (digitosCuitRemitente.length === 11 && digitosDniAlumno.length >= 7) {
    const dniEnCuit = digitosCuitRemitente.slice(2, 10).replace(/^0+/, '');
    const dniAlumnoSinCeros = digitosDniAlumno.replace(/^0+/, '');
    if (dniEnCuit && dniEnCuit === dniAlumnoSinCeros) {
      return {
        coincide: true,
        puntaje: 100,
        motivo: `CUIT/CUIL remitente (${movimiento.remitenteCuitCuil}) corresponde al DNI del alumno`,
      };
    }
  }

  // 2. Coincidencia fuerte por CUIT/CUIL declarado en titularesAlternativos
  const titulares = Array.isArray(alumno.titularesAlternativos) ? alumno.titularesAlternativos : [];
  if (digitosCuitRemitente.length === 11) {
    for (const titular of titulares) {
      const digitosTitular = soloDigitos(titular);
      if (digitosTitular.length === 11 && digitosTitular === digitosCuitRemitente) {
        return {
          coincide: true,
          puntaje: 100,
          motivo: `CUIT/CUIL remitente coincide con titular alternativo (${titular})`,
        };
      }
      if (digitosTitular.length >= 7 && digitosTitular.length <= 8) {
        const dniEnCuit = digitosCuitRemitente.slice(2, 10).replace(/^0+/, '');
        if (dniEnCuit === digitosTitular.replace(/^0+/, '')) {
          return {
            coincide: true,
            puntaje: 95,
            motivo: `DNI de titular alternativo (${titular}) coincide con CUIT/CUIL remitente`,
          };
        }
      }
    }
  }

  // 3. Coincidencia normalizada / parcial por tokens de nombre contra Alumno.nombreCompleto y titularesAlternativos
  const tokensRemitente = tokenizarNombre(movimiento.remitenteNombre);
  const textoRemitenteNorm = tokensRemitente.join(' ');
  if (tokensRemitente.length === 0) {
    return { coincide: false, puntaje: 0, motivo: null };
  }

  const candidatosNombre = [
    { etiqueta: 'titular alumno', valor: alumno.nombreCompleto },
    ...titulares.map((t) => ({ etiqueta: 'titular alternativo', valor: t })),
  ];

  let mejorMatch = { coincide: false, puntaje: 0, motivo: null };

  for (const candidato of candidatosNombre) {
    const tokensCandidato = tokenizarNombre(candidato.valor);
    if (tokensCandidato.length === 0) continue;

    const textoCandidatoNorm = tokensCandidato.join(' ');

    // Coincidencia exacta de todos los tokens sin importar orden ("PEREZ JUAN" === "Juan Pérez")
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
      // Al menos nombre + apellido coinciden (ej. "Juan Ignacio Perez" vs "PEREZ JUAN")
      coincideCandidato = true;
      puntaje = 75 + Math.round((interseccion.length / maxTokens) * 20);
    } else if (
      minTokens === 1 &&
      interseccion.length === 1 &&
      interseccion[0].length >= 5 &&
      (textoRemitenteNorm.includes(textoCandidatoNorm) || textoCandidatoNorm.includes(textoRemitenteNorm))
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

/**
 * Compara dos montos en centavos para evitar errores de coma flotante.
 */
function diferenciaMontoARS(montoA, montoB) {
  const centavosA = Math.round(Number(montoA) * 100);
  const centavosB = Math.round(Number(montoB) * 100);
  return Math.abs(centavosA - centavosB) / 100;
}

/**
 * Cruza automáticamente los MovimientoBancario pendientes de un dojo contra los ComprobanteAlumno
 * y las Cuota pendientes/vencidas/en revisión aplicando Regla A y Regla B.
 *
 * @param {string} dojoId
 * @param {{ fechaReferencia?: Date }} [opciones]
 */
export async function conciliarPagos(dojoId, opciones = {}) {
  const ahora = opciones.fechaReferencia ? new Date(opciones.fechaReferencia) : new Date();

  const [movimientosPendientes, comprobantesPendientes, cuotasAbiertas] = await Promise.all([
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

  const cuotasConciliadasIds = new Set();
  const comprobantesUsadosIds = new Set();
  const conciliacionesRealizadas = [];
  const discrepanciasDetectadas = [];

  for (const mov of movimientosPendientes) {
    const idOpMovNorm = normalizarNumeroOperacion(mov.numeroOperacion);
    const esIdAutogenerado = mov.numeroOperacion.startsWith('AUTO-');

    let matchSeleccionado = null;

    // =========================================================================
    // REGLA A: Coincidencia exacta por ID de Operación + Monto (tolerancia ±1 ARS)
    // =========================================================================
    if (idOpMovNorm && !esIdAutogenerado) {
      for (const comp of comprobantesPendientes) {
        if (comprobantesUsadosIds.has(comp.id)) continue;
        if (!comp.cuota || cuotasConciliadasIds.has(comp.cuotaId)) continue;
        if (comp.cuota.estado === 'PAGADA') continue;

        const idOpCompNorm = normalizarNumeroOperacion(comp.numeroOperacionDetectado);
        if (!idOpCompNorm || idOpCompNorm !== idOpMovNorm) continue;

        const diffConComprobante = diferenciaMontoARS(mov.monto, comp.montoDetectado);
        const diffConCuota = diferenciaMontoARS(mov.monto, comp.cuota.montoEsperado);

        if (diffConComprobante <= TOLERANCIA_REGLA_A_ARS && diffConCuota <= TOLERANCIA_REGLA_A_ARS) {
          matchSeleccionado = {
            regla: 'REGLA_A_ID_OPERACION',
            motivo: `ID de operación coincidente (${mov.numeroOperacion}) con diferencia de $${diffConComprobante.toFixed(2)} ARS`,
            cuota: comp.cuota,
            alumno: comp.alumno,
            comprobante: comp,
          };
          break;
        } else {
          // El ID de operación coincide, pero el importe acreditado en el banco difiere de la cuota/comprobante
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
    // REGLA B: Monto Exacto + Identidad del Pagador (titular o alternativo) en rango de 72 hs
    // =========================================================================
    if (!matchSeleccionado) {
      const candidatosReglaB = [];

      for (const cuota of cuotasAbiertas) {
        if (cuotasConciliadasIds.has(cuota.id)) continue;
        if (!cuota.alumno?.activo) continue;

        // Monto exacto en centavos contra montoEsperado de la cuota
        if (diferenciaMontoARS(mov.monto, cuota.montoEsperado) !== 0) {
          continue;
        }

        // Evaluar identidad del remitente contra Alumno.nombreCompleto o Alumno.titularesAlternativos
        const evalIdentidad = evaluarCoincidenciaIdentidad(mov, cuota.alumno);
        if (!evalIdentidad.coincide) {
          continue;
        }

        // Buscar si existe un comprobante pendiente asociado a esta cuota
        const comprobanteAsociado =
          comprobantesPendientes.find(
            (c) => c.cuotaId === cuota.id && !comprobantesUsadosIds.has(c.id)
          ) || null;

        // Verificar ventana de 72 horas:
        // - Si el alumno subió comprobante: contra fechaDetectada o createdAt del comprobante
        // - Si olvidó subir comprobante: acreditación dentro de las últimas 72 hs respecto a la ejecución
        //   (o dentro de 72 hs de generada la cuota)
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

        // Bonus de prioridad si el alumno ya había subido un comprobante (cuota EN_REVISION)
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

        // Evitar falsos positivos si dos hermanos comparten el mismo padre pagador, monto y puntaje sin comprobante
        const esAmbiguo =
          segundo &&
          segundo.puntajeTotal === mejor.puntajeTotal &&
          segundo.alumno.id !== mejor.alumno.id;

        if (!esAmbiguo) {
          matchSeleccionado = {
            regla: 'REGLA_B_MONTO_IDENTIDAD_72H',
            motivo: `${mejor.motivo} + monto exacto ($${Number(mov.monto).toFixed(2)} ARS) dentro de ventana 72h`,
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
          // Si existía algún comprobante pendiente previo en esa cuota, marcarlo conciliado también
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
    movimientosEvaluados: movimientosPendientes.length,
    totalConciliados: conciliacionesRealizadas.length,
    conciliaciones: conciliacionesRealizadas,
    discrepanciasDetectadas,
  };
}
