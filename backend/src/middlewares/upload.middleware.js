import path from 'node:path';
import multer from 'multer';

export const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);

// Almacenamiento en memoria para subir luego a Cloudflare R2 (o disco local en dev/test)
const storage = multer.memoryStorage();

export function validarArchivoComprobante(_req, file, cb) {
  const mime = String(file?.mimetype || '').trim().toLowerCase();
  const ext = path.extname(file?.originalname || '').toLowerCase();

  if (!ALLOWED_MIME_TYPES.has(mime) || !ALLOWED_EXTENSIONS.has(ext)) {
    const err = new Error(
      'Tipo de archivo no permitido. Solo se aceptan imágenes (JPG, PNG, WEBP) o PDF.'
    );
    err.status = 400;
    return cb(err);
  }

  return cb(null, true);
}

export const uploadComprobanteMiddleware = multer({
  storage,
  fileFilter: validarArchivoComprobante,
  limits: {
    fileSize: 8 * 1024 * 1024, // 8 MB máximo
  },
});
