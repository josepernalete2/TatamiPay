import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';

/**
 * Valida que en producción (`NODE_ENV=production`) exista `ENCRYPTION_KEY`.
 * En development/test permite fallback local para facilitar pruebas.
 */
export function validarConfiguracionCripto() {
  const esProd = String(process.env.NODE_ENV || '').trim().toLowerCase() === 'production';
  const keyEnv = String(process.env.ENCRYPTION_KEY || '').trim();
  if (esProd && !keyEnv) {
    throw new Error(
      'FATAL: ENCRYPTION_KEY es obligatoria cuando NODE_ENV=production. Definila en las variables de entorno antes de iniciar TatamiPay.'
    );
  }
}

function getEncryptionKey() {
  validarConfiguracionCripto();
  const secret =
    process.env.ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    'tatamipay_default_encryption_key_change_in_prod';
  return crypto.createHash('sha256').update(String(secret)).digest();
}

/**
 * Cifra un texto sensible (ej. Contraseña de Aplicación IMAP) usando AES-256-GCM nativo de Node.js.
 * @param {string} plainText
 * @returns {string | null}
 */
export function encryptSecret(plainText) {
  if (!plainText || typeof plainText !== 'string') return null;
  const trimmed = plainText.trim();
  if (!trimmed) return null;

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Descifra un texto previamente cifrado con `encryptSecret`.
 * @param {string | null | undefined} encryptedPayload
 * @returns {string | null}
 */
export function decryptSecret(encryptedPayload) {
  if (!encryptedPayload || typeof encryptedPayload !== 'string') return null;

  try {
    const [ivHex, authTagHex, cipherHex] = encryptedPayload.split(':');
    if (!ivHex || !authTagHex || !cipherHex) return null;

    const key = getEncryptionKey();
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const encrypted = Buffer.from(cipherHex, 'hex');

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}
