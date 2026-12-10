import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🧹 Limpiando por completo datos ficticios anteriores de TatamiPay...');

  // Eliminar absolutamente todos los registros previos para dejar la base 100% limpia
  await prisma.comprobanteAlumno.deleteMany();
  await prisma.movimientoBancario.deleteMany();
  await prisma.cuota.deleteMany();
  await prisma.alumno.deleteMany();
  await prisma.usuario.deleteMany();
  await prisma.dojo.deleteMany();

  console.log('🌱 Creando estructura inicial limpia (0 alumnos, 0 cuotas, 0 movimientos)...');

  // 1. Crear Dojo inicial limpio listo para configurar por el dueño
  const miDojo = await prisma.dojo.create({
    data: {
      nombre: 'Mi Dojo (Prueba)',
      slug: 'mi-dojo',
      pais: 'VE',
      moneda: 'USD',
      identificadorFiscalLabel: 'Cédula / RIF',
      datosTransferenciaLabel: 'Pago Móvil / Cuenta Bancaria',
      aliasCbu: 'Pendiente de configurar',
      cbuCvu: '',
      bancoPrincipal: 'Banesco / Pago Móvil / Zelle',
      emailReceptor: 'tatamipay.pagos+midojo@gmail.com',
      telefonoWhatsapp: null,
      cuotaMensualBase: 30,
      diaVencimientoDefault: 10,
      activo: true,
    },
  });

  // 2. Crear únicamente los dos accesos administrativos reales
  const [superAdminHash, dojoAdminHash] = await Promise.all([
    bcrypt.hash('Admin123!', 10),
    bcrypt.hash('Dojo123!', 10),
  ]);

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

  await prisma.usuario.create({
    data: {
      nombre: 'Administrador Mi Dojo',
      email: 'dojo@tatamipay.com',
      passwordHash: dojoAdminHash,
      rol: 'ADMIN_DOJO',
      dojoId: miDojo.id,
      activo: true,
    },
  });

  console.log('✅ Base de datos limpia y lista para pruebas reales:');
  console.log('   - SuperAdmin: admin@tatamipay.com / Admin123!');
  console.log('   - Admin Dojo: dojo@tatamipay.com / Dojo123! (Dojo: "Mi Dojo (Prueba)" · /mi-dojo)');
  console.log('   - Región inicial: Venezuela (VE) · Moneda: USD ($ 30,00) · 0 datos ficticios.');
}

main()
  .catch((error) => {
    console.error('❌ Error ejecutando seed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
