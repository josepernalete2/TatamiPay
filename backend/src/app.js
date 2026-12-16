import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { errorHandler } from './middlewares/dojo.middleware.js';
import authRoutes from './routes/auth.routes.js';
import dojosRoutes from './routes/dojos.routes.js';
import publicRoutes from './routes/public.routes.js';
import superadminRoutes from './routes/superadmin.routes.js';
import tasasRoutes from './routes/tasas.routes.js';
import webhooksRoutes from './routes/webhooks.routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
  : [];

app.use(
  cors({
    origin: (origin, callback) => {
      // Permitir requests sin origin (curl/webhooks) y localhost en cualquier puerto durante desarrollo
      if (
        !origin ||
        process.env.NODE_ENV !== 'production' ||
        allowedOrigins.includes('*') ||
        allowedOrigins.includes(origin)
      ) {
        return callback(null, true);
      }
      return callback(new Error(`Origen bloqueado por CORS: ${origin}`));
    },
  })
);

// Soportar tanto JSON como texto plano (para webhooks de correos crudos)
app.use(express.json({ limit: '5mb' }));
app.use(express.text({ type: ['text/plain', 'message/rfc822'], limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Archivos estáticos de comprobantes subidos
app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));

// Healthcheck
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    servicio: 'TatamiPay API (Argentina)',
    timestamp: new Date().toISOString(),
  });
});

// Rutas principales SaaS (Auth, SuperAdmin, Dojos protegidos, Portal público y Webhooks)
app.use('/api/auth', authRoutes);
app.use('/api/superadmin', superadminRoutes);
app.use('/api/webhooks', webhooksRoutes);
app.use('/api/tasas', tasasRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/dojos', dojosRoutes);

// 404 para rutas no encontradas
app.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
  });
});

// Manejador global de errores
app.use(errorHandler);

export default app;
