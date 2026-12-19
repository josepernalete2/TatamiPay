import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOCAL_UPLOADS_DIR = path.resolve(__dirname, '../../uploads/comprobantes');

const EXTENSIONES_PERMITIDAS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);
const MIME_A_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

let clienteS3Cache = null;
let firmaConfigCache = null;

export function obtenerConfigR2() {
  const endpoint = String(process.env.R2_ENDPOINT || '').trim();
  const accessKeyId = String(process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = String(process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucket = String(process.env.R2_BUCKET_NAME || '').trim();

  const configurado = Boolean(endpoint && accessKeyId && secretAccessKey && bucket);
  return { configurado, endpoint, accessKeyId, secretAccessKey, bucket };
}

function obtenerClienteR2(cfg) {
  const firma = `${cfg.endpoint}|${cfg.accessKeyId}|${cfg.bucket}`;
  if (clienteS3Cache && firmaConfigCache === firma) {
    return clienteS3Cache;
  }

  clienteS3Cache = new S3Client({
    region: 'auto',
    endpoint: cfg.endpoint,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
  firmaConfigCache = firma;
  return clienteS3Cache;
}

function resolverExtensionSegura(originalname, mimetype) {
  const extOriginal = path.extname(String(originalname || '')).toLowerCase();
  if (EXTENSIONES_PERMITIDAS.has(extOriginal)) return extOriginal;
  const mime = String(mimetype || '').trim().toLowerCase();
  return MIME_A_EXT[mime] || '.pdf';
}

function sanitizarSlug(slugDojo) {
  const limpio = String(slugDojo || 'dojo')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return limpio || 'dojo';
}

/**
 * Sube un comprobante a Cloudflare R2 (si está configurado) o al disco local en development/test.
 * En producción sin credenciales R2 lanza un error explícito para evitar almacenamiento efímero.
 *
 * @returns {Promise<string>} Clave R2 (`comprobantes/{slug}/...`) o ruta relativa local (`/uploads/comprobantes/...`).
 */
export async function subirComprobante({ buffer, mimetype, originalname, slugDojo }) {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    throw new Error('El archivo del comprobante no contiene datos válidos.');
  }

  const cfg = obtenerConfigR2();
  const slug = sanitizarSlug(slugDojo);
  const ext = resolverExtensionSegura(originalname, mimetype);
  const timestamp = Date.now();
  const random = crypto.randomBytes(4).toString('hex');

  if (cfg.configurado) {
    const key = `comprobantes/${slug}/${timestamp}-${random}${ext}`;
    const cliente = obtenerClienteR2(cfg);
    await cliente.send(
      new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: key,
        Body: buffer,
        ContentType: mimetype || 'application/octet-stream',
      })
    );
    return key;
  }

  if (process.env.NODE_ENV === 'production') {
    const err = new Error(
      'Almacenamiento Cloudflare R2 no configurado en producción. Define R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY y R2_BUCKET_NAME.'
    );
    err.status = 500;
    throw err;
  }

  // Fallback automático a disco local solo en development/test
  if (!fs.existsSync(LOCAL_UPLOADS_DIR)) {
    fs.mkdirSync(LOCAL_UPLOADS_DIR, { recursive: true });
  }
  const filename = `${slug}-comprobante-${timestamp}-${random}${ext}`;
  const destino = path.join(LOCAL_UPLOADS_DIR, filename);
  await fs.promises.writeFile(destino, buffer);
  return `/uploads/comprobantes/${filename}`;
}

/**
 * Resuelve una ruta o clave de comprobante para su visualización por el administrador:
 * - Clave R2 (`comprobantes/...`) -> genera URL firmada temporal (15 min por defecto).
 * - Ruta local (`/uploads/...`) o URL externa (`http(s)://...`) -> devuelve tal cual.
 */
export async function obtenerUrlComprobante(rutaOKey, { expiresIn = 900 } = {}) {
  if (!rutaOKey) return null;
  const valor = String(rutaOKey).trim();
  if (!valor) return null;

  if (valor.startsWith('/uploads/') || /^https?:\/\//i.test(valor)) {
    return valor;
  }

  if (valor.startsWith('comprobantes/')) {
    const cfg = obtenerConfigR2();
    if (!cfg.configurado) {
      return null;
    }
    try {
      const cliente = obtenerClienteR2(cfg);
      const command = new GetObjectCommand({
        Bucket: cfg.bucket,
        Key: valor,
      });
      return await getSignedUrl(cliente, command, { expiresIn });
    } catch (err) {
      console.warn(`⚠️  [Storage R2] No se pudo firmar URL para ${valor}:`, err.message);
      return null;
    }
  }

  return valor;
}
