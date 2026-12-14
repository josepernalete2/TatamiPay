import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🧹 Eliminando todos los registros previos de TatamiPay (0 dojos, 0 alumnos, 0 movimientos)...');

  await prisma.comprobanteAlumno.deleteMany();
  await prisma.movimientoBancario.deleteMany();
  await prisma.cuota.deleteMany();
  await prisma.alumno.deleteMany();
  await prisma.usuario.deleteMany();
  await prisma.dojo.deleteMany();

  const superAdminHash = await bcrypt.hash('Admin123!', 10);

  await prisma.usuario.create({
    data: {
      nombre: 'SuperAdmin TatamiPay',
      email: 'admin@tatamipay.com',
      passwordHash: superAdminHash,
      rol: 'SUPERADMIN',
      dojoId: null,
      activo: true,
    },
  });

  console.log('✅ Base de datos inicializada en limpio:');
  console.log('   - Único usuario creado: SuperAdmin -> admin@tatamipay.com / Admin123!');
  console.log('   - Dojos precargados: 0 (crealos manualmente desde /superadmin en modalidad VE o AR).');
}

main()
  .catch((error) => {
    console.error('❌ Error ejecutando seed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
