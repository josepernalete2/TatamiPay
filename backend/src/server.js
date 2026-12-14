import 'dotenv/config';
import app from './app.js';
import { iniciarImapListener } from './services/imapListener.service.js';
import { iniciarCronMensual } from './jobs/mensual.job.js';

const PORT = Number(process.env.PORT) || 4000;

app.listen(PORT, () => {
  console.log(`🥋 TatamiPay Backend API corriendo en http://localhost:${PORT}`);
  iniciarImapListener();
  iniciarCronMensual();
});
