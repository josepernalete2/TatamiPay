/**
 * Parseo seguro de montos en formato internacional o latinoamericano/español.
 * Nunca convierte un punto de miles en decimal:
 *  - "28.197,60" -> 28197.6
 *  - "28.197"    -> 28197
 *  - "28,197.60" -> 28197.6
 *  - "939,92"    -> 939.92
 *  - "939.9233"  -> 939.9233 (con decimales: 4)
 *  - 30          -> 30
 *
 * @param {string | number | null | undefined} valorRaw
 * @param {{ decimales?: number }} [opciones]
 * @returns {number | null}
 */
export function parseMontoSeguro(valorRaw, { decimales = 2 } = {}) {
  const factor = 10 ** decimales;

  if (typeof valorRaw === 'number') {
    if (!Number.isFinite(valorRaw) || valorRaw <= 0) return null;
    return Math.round(valorRaw * factor) / factor;
  }

  if (valorRaw === null || valorRaw === undefined) return null;
  const texto = String(valorRaw).trim();
  if (!texto) return null;

  let limpio = texto
    .replace(
      /(?:Bs\.?\s*D?\.?|Bs\.?\s*S?\.?|VES|Bol[ií]vares|ARS|AR\$|USD|US\$|U\$S|EUR|€|\$|\s)/gi,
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
      // Formato VE / AR: "28.197,60" -> "28197.60"
      limpio = limpio.replace(/\./g, '').replace(',', '.');
    } else {
      // Formato US: "28,197.60" -> "28197.60"
      limpio = limpio.replace(/,/g, '');
    }
  } else if (tieneComa) {
    const partes = limpio.split(',');
    if (partes.length === 2 && partes[1].length <= Math.max(2, decimales)) {
      // Decimal con coma: "939,92" o "28197,60"
      limpio = `${partes[0]}.${partes[1]}`;
    } else {
      // Separador de miles con coma: "28,197" o "1,250,000"
      limpio = limpio.replace(/,/g, '');
    }
  } else if (tienePunto) {
    const partes = limpio.split('.');
    if (partes.length > 2) {
      // Múltiples puntos de miles: "1.280.000"
      limpio = limpio.replace(/\./g, '');
    } else if (partes.length === 2 && partes[1].length === 3 && partes[0] !== '0') {
      // Punto de miles español: "28.197" -> "28197" (NO 28.20!)
      limpio = `${partes[0]}${partes[1]}`;
    }
  }

  const numero = Number.parseFloat(limpio);
  if (!Number.isFinite(numero) || numero <= 0) return null;

  return Math.round(numero * factor) / factor;
}

/**
 * Convierte un monto en USD/EUR a Bolívares usando la tasa BCV vigente con precisión exacta (2 decimales).
 */
export function calcularMontoBolivaresBcv(montoDivisa, tasaBcv) {
  const base = parseMontoSeguro(montoDivisa, { decimales: 2 });
  const tasa = parseMontoSeguro(tasaBcv, { decimales: 4 });
  if (!base || !tasa) return null;
  return Number((base * tasa).toFixed(2));
}
