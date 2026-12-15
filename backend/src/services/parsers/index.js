import { parsearCorreoAR, detectarBancoAR, extraerCuitCuilAR } from './ar/index.js';
import {
  parsearCorreoVE,
  detectarBancoVE,
  extraerCedulaRifVE,
  extraerTelefonoPagoMovilVE,
} from './ve/index.js';
import { limpiarTextoCorreo, parsearMontoUniversal } from './common.js';

/**
 * Orquestador de parsers por país (`AR` | `VE`).
 * Devuelve el contrato estándar:
 * { monto, moneda, referencia, fecha, bancoOrigen, titularOrigen }
 * junto a metadatos auxiliares para conciliación de identidad.
 */
export function parsearCorreoBancario(textoCorreo, configDojo = {}) {
  if (!textoCorreo || typeof textoCorreo !== 'string' || !textoCorreo.trim()) {
    throw new Error('El texto del correo bancario está vacío o es inválido.');
  }

  const pais = String(configDojo.pais || 'VE').trim().toUpperCase() === 'AR' ? 'AR' : 'VE';

  if (pais === 'AR') {
    return parsearCorreoAR(textoCorreo, configDojo);
  }
  return parsearCorreoVE(textoCorreo, configDojo);
}

export {
  parsearCorreoAR,
  parsearCorreoVE,
  detectarBancoAR,
  detectarBancoVE,
  extraerCuitCuilAR,
  extraerCedulaRifVE,
  extraerTelefonoPagoMovilVE,
  limpiarTextoCorreo,
  parsearMontoUniversal,
};
