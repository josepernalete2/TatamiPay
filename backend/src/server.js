import 'dotenv/config';
import app from './app.js';
import { validarConfiguracionCripto } from './utils/crypto.js';
import { validarConfiguracionJwt } from './middlewares/auth.middleware.js';
import { iniciarImapListener } from './services/imapListener.service.js';
import { iniciarCronMensual } from './jobs/mensual.job.js';
import { sincronizarTasas } from './services/tasas.service.js';

// Fallar rápido en producción si faltan secretos obligatorios
validarConfiguracionCripto();
validarConfiguracionJwt();

// Manejadores globales para evitar que fallos temporales de red/IMAP detengan Express
process.on('unhandledRejection', (reason) => {
  const msg = reason instanceof Error ? `${reason.message} (${reason.code || 'sin código'})` : String(reason);
  console.error(`⚠️  [Servidor] Promesa rechazada no capturada (Express sigue activo): ${msg}`);
});

process.on('uncaughtException', (err) => {
  const msg = err instanceof Error ? `${err.message} (${err.code || 'sin código'})` : String(err);
  console.error(`⚠️  [Servidor] Excepción no capturada (Express sigue activo): ${msg}`);
});

const PORT = Number(process.env.PORT) || 4000;

app.listen(PORT, () => {
  console.log(`🥋 TatamiPay Backend API corriendo en http://localhost:${PORT}`);
  iniciarImapListener();
  iniciarCronMensual();

  // Sincronización inicial de tasas en segundo plano (sin bloquear el arranque)
  sincronizarTasas()
    .then((res) => {
      console.log(`💱 [Tasas] Sincronización inicial completada: ${res.totalActualizadas} tasas listas.`);
    })
    .catch((err) => {
      console.warn(`⚠️  [Tasas] Sincronización inicial diferida: ${err.message}`);
    });
});
