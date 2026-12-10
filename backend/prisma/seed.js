import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Iniciando seed de TatamiPay (Mercado Argentina)...');

  const ahora = new Date();
  const mesActual = ahora.getMonth() + 1;
  const anioActual = ahora.getFullYear();

  // Limpiar datos previos del Dojo Tauro para que el seed sea 100% idempotente
  const dojoExistente = await prisma.dojo.findUnique({ where: { slug: 'tauro' } });
  if (dojoExistente) {
    await prisma.dojo.delete({ where: { id: dojoExistente.id } });
    console.log('♻️  Datos anteriores de Dojo Tauro limpiados.');
  }

  // 1. Crear Dojo Tauro
  const dojoTauro = await prisma.dojo.create({
    data: {
      nombre: 'Dojo Tauro',
      slug: 'tauro',
      aliasCbu: 'TAURO.DOJO.MP',
      cbuCvu: '0000003100084920174625',
      bancoPrincipal: 'Mercado Pago / Transferencia',
      emailReceptor: 'pagos+tauro@tatamipay.app',
      telefonoWhatsapp: null,
      cuotaMensualBase: 35000,
      diaVencimientoDefault: 10,
      activo: true,
    },
  });

  // 1.b Crear Usuarios SaaS (SuperAdmin + Dueña Dojo Tauro) con bcryptjs
  const [superAdminHash, adminTauroHash] = await Promise.all([
    bcrypt.hash('Admin123!', 10),
    bcrypt.hash('Tauro123!', 10),
  ]);

  await prisma.usuario.upsert({
    where: { email: 'admin@tatamipay.com' },
    update: {
      nombre: 'SuperAdmin TatamiPay',
      passwordHash: superAdminHash,
      rol: 'SUPERADMIN',
      dojoId: null,
      activo: true,
    },
    create: {
      nombre: 'SuperAdmin TatamiPay',
      email: 'admin@tatamipay.com',
      passwordHash: superAdminHash,
      rol: 'SUPERADMIN',
      dojoId: null,
      activo: true,
    },
  });

  await prisma.usuario.upsert({
    where: { email: 'tauro@tatamipay.com' },
    update: {
      nombre: 'Laura Sensei (Dojo Tauro)',
      passwordHash: adminTauroHash,
      rol: 'ADMIN_DOJO',
      dojoId: dojoTauro.id,
      activo: true,
    },
    create: {
      nombre: 'Laura Sensei (Dojo Tauro)',
      email: 'tauro@tatamipay.com',
      passwordHash: adminTauroHash,
      rol: 'ADMIN_DOJO',
      dojoId: dojoTauro.id,
      activo: true,
    },
  });

  console.log('🔐 Usuarios creados: SuperAdmin (admin@tatamipay.com) y Dueña Dojo (tauro@tatamipay.com)');

  console.log(`🥋 Dojo creado: ${dojoTauro.nombre} (slug: "${dojoTauro.slug}") - Cuota base: $35.000 ARS`);

  // 2. Definir 8 alumnos argentinos realistas (BJJ, MMA, Judo, Taekwondo, Boxeo)
  const definicionAlumnos = [
    {
      // 1) PAGADA - Transferencia propia por Mercado Pago
      nombreCompleto: 'Matías Nicolás Fernández',
      dni: '38452910',
      telefono: '+54 9 11 5432-8910',
      email: 'matias.fernandez@gmail.com.ar',
      titularesAlternativos: [],
      diaVencimientoPersonal: null,
      estadoCuota: 'PAGADA',
      pagoInfo: {
        bancoOrigen: 'Mercado Pago',
        numeroOperacion: '88412093411',
        remitenteNombre: 'Matias Nicolas Fernandez',
        remitenteCuitCuil: '20-38452910-4',
        rawTextoCorreo:
          'Mercado Pago: Recibiste una transferencia de Matias Nicolas Fernandez por $ 35.000,00. Número de operación: 88412093411. CUIT/CUIL: 20-38452910-4.',
      },
    },
    {
      // 2) PAGADA - Transferencia desde Banco Galicia (orden Apellido Nombre)
      nombreCompleto: 'Valentina Sofía Morales',
      dni: '41298734',
      telefono: '+54 9 11 6120-3345',
      email: 'valen.morales@hotmail.com',
      titularesAlternativos: [],
      diaVencimientoPersonal: null,
      estadoCuota: 'PAGADA',
      pagoInfo: {
        bancoOrigen: 'Banco Galicia',
        numeroOperacion: 'GAL-009283741',
        remitenteNombre: 'MORALES VALENTINA SOFIA',
        remitenteCuitCuil: '27-41298734-9',
        rawTextoCorreo:
          'Banco Galicia - Aviso de Transferencia Recibida. Importe: $ 35.000,00. Ordenante: MORALES VALENTINA SOFIA. CUIT: 27-41298734-9. Nro. de comprobante: GAL-009283741.',
      },
    },
    {
      // 3) PAGADA - Juvenil cuya cuota transfirió su padre (titular alternativo) vía Santander
      nombreCompleto: 'Santiago Tomás Pereyra',
      dni: '46890123',
      telefono: '+54 9 11 4987-1122',
      email: 'santi.pereyra.bjj@gmail.com',
      titularesAlternativos: ['Gustavo Ariel Pereyra', '20-23984512-7'],
      diaVencimientoPersonal: 10,
      estadoCuota: 'PAGADA',
      pagoInfo: {
        bancoOrigen: 'Santander',
        numeroOperacion: 'SAN-773829104',
        remitenteNombre: 'PEREYRA GUSTAVO ARIEL',
        remitenteCuitCuil: '20-23984512-7',
        rawTextoCorreo:
          'Santander te avisa: Acreditamos una transferencia en tu cuenta. Monto: ARS 35.000,00. Titular origen: PEREYRA GUSTAVO ARIEL (CUIT 20-23984512-7). Número de transacción: SAN-773829104.',
      },
    },
    {
      // 4) PENDIENTE - Con madre en titularesAlternativos lista para probar Regla B (sin comprobante)
      nombreCompleto: 'Bautista Joaquín Gómez',
      dni: '47112398',
      telefono: '+54 9 11 5890-7741',
      email: 'marta.quiroga.familia@gmail.com',
      titularesAlternativos: ['Marta Susana Quiroga', '27-21458930-4'],
      diaVencimientoPersonal: 15,
      estadoCuota: 'PENDIENTE',
    },
    {
      // 5) PENDIENTE - Adulto al día dentro del plazo
      nombreCompleto: 'Camila Agustina Ledesma',
      dni: '39765412',
      telefono: '+54 9 351 623-9081',
      email: 'cami.ledesma@yahoo.com.ar',
      titularesAlternativos: [],
      diaVencimientoPersonal: 15,
      estadoCuota: 'PENDIENTE',
    },
    {
      // 6) EN_REVISION - Ya subió comprobante (#89451203948) esperando webhook de Mercado Pago (ideal para probar Regla A)
      nombreCompleto: 'Lucas Ezequiel Sosa',
      dni: '36901245',
      telefono: '+54 9 11 3344-5566',
      email: 'lucas.sosa.mma@gmail.com',
      titularesAlternativos: [],
      diaVencimientoPersonal: 10,
      estadoCuota: 'EN_REVISION',
      comprobantePendiente: {
        archivoUrl: '/uploads/comprobantes/seed-lucas-sosa-mp.pdf',
        montoDetectado: 35000,
        numeroOperacionDetectado: '89451203948',
        remitenteDetectado: 'Lucas Ezequiel Sosa',
        estadoValidacion: 'PENDIENTE_BANCO',
      },
    },
    {
      // 7) VENCIDA - Moroso con vencimiento día 5 y titular alternativo (pareja)
      nombreCompleto: 'Franco Daniel Villalba',
      dni: '34812093',
      telefono: '+54 9 221 501-4490',
      email: 'franco.villalba@gmail.com',
      titularesAlternativos: ['Carolina Belén Méndez', '27-35112890-2'],
      diaVencimientoPersonal: 5,
      estadoCuota: 'VENCIDA',
    },
    {
      // 8) VENCIDA - Morosa con comprobante con discrepancia de monto ($25.000 declarados vs $35.000 cuota)
      nombreCompleto: 'Julieta Micaela Ríos',
      dni: '42560198',
      telefono: '+54 9 341 478-2219',
      email: 'juli.rios.tkd@gmail.com',
      titularesAlternativos: [],
      diaVencimientoPersonal: 5,
      estadoCuota: 'VENCIDA',
      comprobanteDiscrepancia: {
        archivoUrl: '/uploads/comprobantes/seed-julieta-rios-parcial.jpg',
        montoDetectado: 25000,
        numeroOperacionDetectado: 'BRU-55192031',
        remitenteDetectado: 'Julieta Micaela Rios',
        estadoValidacion: 'DISCREPANCIA',
      },
    },
  ];

  for (const item of definicionAlumnos) {
    const fechaAcreditacionPago = new Date(ahora.getTime() - 24 * 60 * 60 * 1000);

    const alumno = await prisma.alumno.create({
      data: {
        dojoId: dojoTauro.id,
        nombreCompleto: item.nombreCompleto,
        dni: item.dni,
        telefono: item.telefono,
        email: item.email,
        titularesAlternativos: item.titularesAlternativos,
        diaVencimientoPersonal: item.diaVencimientoPersonal,
        activo: true,
      },
    });

    const cuota = await prisma.cuota.create({
      data: {
        dojoId: dojoTauro.id,
        alumnoId: alumno.id,
        mes: mesActual,
        anio: anioActual,
        montoEsperado: dojoTauro.cuotaMensualBase,
        estado: item.estadoCuota,
        fechaPago: item.estadoCuota === 'PAGADA' ? fechaAcreditacionPago : null,
      },
    });

    if (item.pagoInfo) {
      await prisma.movimientoBancario.create({
        data: {
          dojoId: dojoTauro.id,
          bancoOrigen: item.pagoInfo.bancoOrigen,
          monto: dojoTauro.cuotaMensualBase,
          remitenteNombre: item.pagoInfo.remitenteNombre,
          remitenteCuitCuil: item.pagoInfo.remitenteCuitCuil,
          numeroOperacion: item.pagoInfo.numeroOperacion,
          fechaAcreditacion: fechaAcreditacionPago,
          rawTextoCorreo: item.pagoInfo.rawTextoCorreo,
          conciliado: true,
          cuotaId: cuota.id,
        },
      });

      await prisma.comprobanteAlumno.create({
        data: {
          dojoId: dojoTauro.id,
          alumnoId: alumno.id,
          cuotaId: cuota.id,
          archivoUrl: `/uploads/comprobantes/seed-${alumno.dni}.pdf`,
          montoDetectado: dojoTauro.cuotaMensualBase,
          numeroOperacionDetectado: item.pagoInfo.numeroOperacion,
          fechaDetectada: fechaAcreditacionPago,
          remitenteDetectado: item.pagoInfo.remitenteNombre,
          estadoValidacion: 'CONCILIADO_AUTO',
        },
      });
    }

    if (item.comprobantePendiente) {
      await prisma.comprobanteAlumno.create({
        data: {
          dojoId: dojoTauro.id,
          alumnoId: alumno.id,
          cuotaId: cuota.id,
          archivoUrl: item.comprobantePendiente.archivoUrl,
          montoDetectado: item.comprobantePendiente.montoDetectado,
          numeroOperacionDetectado: item.comprobantePendiente.numeroOperacionDetectado,
          fechaDetectada: new Date(ahora.getTime() - 2 * 60 * 60 * 1000),
          remitenteDetectado: item.comprobantePendiente.remitenteDetectado,
          estadoValidacion: item.comprobantePendiente.estadoValidacion,
        },
      });
    }

    if (item.comprobanteDiscrepancia) {
      await prisma.comprobanteAlumno.create({
        data: {
          dojoId: dojoTauro.id,
          alumnoId: alumno.id,
          cuotaId: cuota.id,
          archivoUrl: item.comprobanteDiscrepancia.archivoUrl,
          montoDetectado: item.comprobanteDiscrepancia.montoDetectado,
          numeroOperacionDetectado: item.comprobanteDiscrepancia.numeroOperacionDetectado,
          fechaDetectada: new Date(ahora.getTime() - 48 * 60 * 60 * 1000),
          remitenteDetectado: item.comprobanteDiscrepancia.remitenteDetectado,
          estadoValidacion: item.comprobanteDiscrepancia.estadoValidacion,
        },
      });
    }
  }

  // Agregar 1 transferencia bancaria no conciliada (ej. seña de kimono por $15.000) para enriquecer /movimientos
  await prisma.movimientoBancario.create({
    data: {
      dojoId: dojoTauro.id,
      bancoOrigen: 'Ualá',
      monto: 15000,
      remitenteNombre: 'RODRIGO HERNAN CASTRO',
      remitenteCuitCuil: '20-37112098-3',
      numeroOperacion: 'UAL-99401283',
      fechaAcreditacion: new Date(ahora.getTime() - 6 * 60 * 60 * 1000),
      rawTextoCorreo:
        'Ualá: Recibiste una transferencia de RODRIGO HERNAN CASTRO por $ 15.000,00. ID de transferencia: UAL-99401283. CUIT: 20-37112098-3.',
      conciliado: false,
      cuotaId: null,
    },
  });

  console.log('✅ Seed completado con éxito:');
  console.log('   - 1 Dojo: Dojo Tauro (slug: "tauro", Alias: TAURO.DOJO.MP, Cuota: $35.000 ARS)');
  console.log('   - 8 Alumnos: 3 PAGADA, 2 PENDIENTE, 1 EN_REVISION, 2 VENCIDA');
  console.log('   - 3 Titulares alternativos familiares configurados + movimientos y alertas listos.');
}

main()
  .catch((error) => {
    console.error('❌ Error ejecutando seed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
