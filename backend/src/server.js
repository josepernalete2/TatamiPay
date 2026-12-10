import 'dotenv/config';
import app from './app.js';

const PORT = Number(process.env.PORT) || 4000;

app.listen(PORT, () => {
  console.log(`🥋 TatamiPay Backend API corriendo en http://localhost:${PORT}`);
  console.log(`📊 Dashboard Dojo Tauro: http://localhost:${PORT}/api/dojos/tauro/dashboard`);
});
