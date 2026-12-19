import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const isProd = process.env.NODE_ENV === 'production';
  const email = (process.env.SUPERADMIN_EMAIL || (isProd ? '' : 'admin@tatamipay.com'))
    .trim()
    .toLowerCase();
  const password = (process.env.SUPERADMIN_PASSWORD || (isProd ? '' : 'Admin123!')).trim();
  const nombre = (process.env.SUPERADMIN_NOMBRE || 'SuperAdmin TatamiPay').trim();

  if (!email || !password) {
    throw new Error(
      'En producción debes definir SUPERADMIN_EMAIL y SUPERADMIN_PASSWORD antes de ejecutar el seed.'
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const superAdmin = await prisma.usuario.upsert({
    where: { email },
    update: {
      nombre,
      rol: 'SUPERADMIN',
      dojoId: null,
      activo: true,
    },
    create: {
      nombre,
      email,
      passwordHash,
      rol: 'SUPERADMIN',
      dojoId: null,
      activo: true,
    },
  });

  console.log('✅ Seed completado (entorno limpio):');
  console.log(`   - SuperAdmin asegurado (upsert): ${superAdmin.email}`);
  console.log('   - Dojos precargados: 0');
}

main()
  .catch((error) => {
    console.error('❌ Error ejecutando seed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
