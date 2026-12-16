import 'dotenv/config';
import app from './app.js';
import { iniciarImapListener } from './services/imapListener.service.js';
import { iniciarCronMensual } from './jobs/mensual.job.js';
import { sincronizarTasas } from './services/tasas.service.js';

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
