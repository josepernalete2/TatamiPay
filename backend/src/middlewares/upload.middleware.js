import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, '../../uploads/comprobantes');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const slug = req.params.slugDojo || 'dojo';
    const ext = path.extname(file.originalname || '').toLowerCase() || '.pdf';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'].includes(ext) ? ext : '.bin';
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `${slug}-comprobante-${uniqueSuffix}${safeExt}`);
  },
});

export const uploadComprobanteMiddleware = multer({
  storage,
  limits: {
    fileSize: 8 * 1024 * 1024, // 8 MB máximo
  },
});
