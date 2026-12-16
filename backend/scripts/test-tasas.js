import 'dotenv/config';
import prisma from '../src/lib/prisma.js';
import { convertirMonto, sincronizarTasas } from '../src/services/tasas.service.js';

async function main() {
  const res = await sincronizarTasas();
  console.log('\n=== TASAS SINCRONIZADAS (VE y AR) ===');
  console.table(
    res.tasas.map((t) => ({
      pais: t.pais,
      codigo: t.codigo,
      nombre: t.nombre,
      valor: t.valor,
      destino: t.monedaDestino,
      fuente: t.fuente,
    }))
  );

  if (res.errores.length > 0) {
    console.warn('Errores parciales:', res.errores);
  }

  const convVe = await convertirMonto(30, 'USD', 'VE');
  const convAr = await convertirMonto(30, 'USD', 'AR', 'USD_BLUE_AR');
  console.log('Conversión ejemplo 30 USD -> VE (USD_BCV):', convVe?.montoLocalCalculado, convVe?.monedaDestino);
  console.log('Conversión ejemplo 30 USD -> AR (USD_BLUE_AR):', convAr?.montoLocalCalculado, convAr?.monedaDestino);
}

main()
  .catch((err) => {
    console.error('Error:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
