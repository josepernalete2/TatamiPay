import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import prisma from '../lib/prisma.js';
import { decryptSecret } from '../utils/crypto.js';
import { conciliarPagos } from './conciliacion.service.js';
import { parsearCorreoBancario } from './parsers/index.js';

const INTERVALO_REVISION_GLOBAL_MS = 60 * 1000;
const INTERVALO_REVISION_DOJOS_MS = 90 * 1000;
const REINTENTO_CONEXION_MS = 30 * 1000;

/**
 * Extrae todas las direcciones destinatarias de un correo parseado (incluyendo headers de reenvío).
 */
export function extraerDireccionesDestinatario(parsedMail) {
  const direcciones = new Set();

  const agregarDesdeObjetoAddress = (addrObj) => {
    if (!addrObj) return;
    const lista = Array.isArray(addrObj) ? addrObj : [addrObj];
    for (const item of lista) {
      if (Array.isArray(item?.value)) {
        for (const v of item.value) {
          if (v?.address) direcciones.add(String(v.address).trim().toLowerCase());
        }
      } else if (typeof item === 'string') {
        const matches = item.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || [];
        matches.forEach((m) => direcciones.add(m.toLowerCase()));
      }
    }
  };

  agregarDesdeObjetoAddress(parsedMail.to);
  agregarDesdeObjetoAddress(parsedMail.cc);
  agregarDesdeObjetoAddress(parsedMail.bcc);

  if (parsedMail.headers && typeof parsedMail.headers.get === 'function') {
    const headersReenvio = [
      'delivered-to',
      'x-original-to',
      'x-forwarded-to',
      'envelope-to',
      'x-envelope-to',
    ];
    for (const h of headersReenvio) {
      const val = parsedMail.headers.get(h);
      if (val) {
        agregarDesdeObjetoAddress(typeof val === 'string' ? val : val?.text || String(val));
      }
    }
  }

  return Array.from(direcciones);
}

export function extraerSlugsDesdeDestinatarios(direcciones = []) {
  const slugs = new Set();

  for (const email of direcciones) {
    const limpio = String(email || '').trim().toLowerCase();
    const matchPlus = limpio.match(/^[^+@]+\+([a-z0-9-]+)@/);
    if (matchPlus?.[1]) slugs.add(matchPlus[1]);

    const matchPrefijo = limpio.match(/^pagos[._-]([a-z0-9-]+)@/);
    if (matchPrefijo?.[1]) slugs.add(matchPrefijo[1]);
  }

  return Array.from(slugs);
}

export async function resolverDojoPorDestinatarios(direcciones = []) {
  if (!direcciones.length) return null;

  const dojoPorEmail = await prisma.dojo.findFirst({
    where: {
      activo: true,
      OR: direcciones.map((dir) => ({
        emailReceptor: { equals: dir, mode: 'insensitive' },
      })),
    },
  });

  if (dojoPorEmail) return dojoPorEmail;

  const slugs = extraerSlugsDesdeDestinatarios(direcciones);
  if (slugs.length > 0) {
    const dojoPorSlug = await prisma.dojo.findFirst({
      where: {
        activo: true,
        slug: { in: slugs },
      },
    });
    if (dojoPorSlug) return dojoPorSlug;
  }

  return null;
}

export async function procesarNotificacionBancariaDojo(
  dojo,
  { textoCorreo, asunto = '', remitenteEmail = '', fechaRecibido }
) {
  const parsed = parsearCorreoBancario(textoCorreo, {
    pais: dojo.pais,
    moneda: dojo.moneda,
    asunto,
    remitenteEmail,
    fechaRecibido,
  });

  if (parsed.monto === null || parsed.monto <= 0) {
    return {
      procesado: false,
      motivo: 'SIN_MONTO_DETECTADO',
      parsed,
    };
  }

  const numeroOperacionFinal = String(parsed.referencia || parsed.numeroOperacion);

  const existente = await prisma.movimientoBancario.findUnique({
    where: {
      dojoId_numeroOperacion: {
        dojoId: dojo.id,
        numeroOperacion: numeroOperacionFinal,
      },
    },
  });

  if (existente) {
    const conciliacion = await conciliarPagos(dojo.id);
    return {
      procesado: true,
      duplicado: true,
      movimiento: existente,
      conciliacion,
    };
  }

  const nuevoMovimiento = await prisma.movimientoBancario.create({
    data: {
      dojoId: dojo.id,
      bancoOrigen: parsed.bancoOrigen,
      moneda: parsed.moneda || dojo.moneda || 'USD',
      monto: parsed.monto,
      remitenteNombre: parsed.remitenteNombre,
      remitenteCuitCuil: parsed.remitenteCuitCuil,
      numeroOperacion: numeroOperacionFinal,
      fechaAcreditacion: parsed.fechaAcreditacion,
      rawTextoCorreo: String(textoCorreo),
      conciliado: false,
    },
  });

  const conciliacion = await conciliarPagos(dojo.id);

  return {
    procesado: true,
    duplicado: false,
    movimiento: nuevoMovimiento,
    conciliacion,
  };
}

/**
 * Prueba en vivo la conexión IMAP directa con el correo propio de un dojo (Gmail / Outlook / etc.)
 * sin modificar ningún mensaje.
 */
export async function probarConexionImap({ host = 'imap.gmail.com', port = 993, user, pass }) {
  if (!user || !pass) {
    throw new Error('Ingresá tu correo electrónico y tu Contraseña de Aplicación para probar.');
  }

  const client = new ImapFlow({
    host: String(host).trim() || 'imap.gmail.com',
    port: Number.parseInt(port, 10) || 993,
    secure: true,
    auth: {
      user: String(user).trim(),
      pass: String(pass).trim(),
    },
    logger: false,
    connectionTimeout: 12000,
    greetingTimeout: 10000,
  });

  try {
    await client.connect();
    const status = await client.status('INBOX', { messages: true, unseen: true });
    await client.logout();

    return {
      ok: true,
      host,
      port: Number.parseInt(port, 10) || 993,
      user: String(user).trim(),
      mensajesTotales: status.messages ?? 0,
      mensajesNoLeidos: status.unseen ?? 0,
    };
  } catch (err) {
    try {
      client.close();
    } catch {
      // Ignorar
    }

    const msg = String(err?.responseText || err?.message || '');
    if (/invalid credentials|authentication failed|application-specific password/i.test(msg)) {
      throw new Error(
        'Correo o Contraseña de Aplicación incorrectos. En Gmail debés activar Verificación en 2 pasos y generar una "Contraseña de aplicación" de 16 letras.'
      );
    }
    throw new Error(`No se pudo conectar al servidor de correo (${host}): ${msg || 'Timeout'}`);
  }
}

/**
 * Revisa los mensajes no leídos (`UNSEEN`) de la bandeja propia de un Dojo específico.
 * Solo marca como leído si el correo contenía una notificación bancaria válida, para no tocar correos personales del dueño.
 */
async function revisarBuzonPropioDeDojo(dojo) {
  const passwordReal = decryptSecret(dojo.imapPassEncrypted);
  if (!dojo.imapUser || !passwordReal) return;

  const client = new ImapFlow({
    host: (dojo.imapHost || 'imap.gmail.com').trim(),
    port: dojo.imapPort || 993,
    secure: true,
    auth: {
      user: dojo.imapUser.trim(),
      pass: passwordReal,
    },
    logger: false,
    connectionTimeout: 15000,
  });

  client.on('error', () => {
    // Evitar crash no capturado por socket cerrado
  });

  let lock;
  try {
    await client.connect();
    lock = await client.getMailboxLock('INBOX');

    // Revisar solo correos no leídos de los últimos 3 días para rapidez y seguridad
    const haceTresDias = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const uids = await client.search({ seen: false, since: haceTresDias }, { uid: true });

    if (!uids || uids.length === 0) return;

    // Procesar como máximo los 20 más recientes por ciclo
    const lote = uids.slice(-20);

    for (const uid of lote) {
      try {
        const msg = await client.fetchOne(uid, { source: true }, { uid: true });
        if (!msg?.source) continue;

        const parsedMail = await simpleParser(msg.source);
        const textoCorreo = String(parsedMail.text || parsedMail.html || '').trim();
        if (!textoCorreo) continue;

        const resultado = await procesarNotificacionBancariaDojo(dojo, {
          textoCorreo,
          asunto: parsedMail.subject || '',
          remitenteEmail: parsedMail.from?.text || '',
          fechaRecibido: parsedMail.date,
        });

        // Solo marcar leído si efectivamente era un correo bancario con monto válido
        if (resultado.procesado) {
          await client.messageFlagsAdd(uid, ['\\Seen'], { uid: true });
          const cant = resultado.conciliacion?.totalConciliados ?? 0;
          console.log(
            `✅ [IMAP Dojo "${dojo.slug}"] Op #${resultado.movimiento.numeroOperacion} (${resultado.movimiento.moneda} ${resultado.movimiento.monto}) | Conciliadas: ${cant}`
          );
        }
      } catch (errMsg) {
        console.error(`⚠️  [IMAP Dojo "${dojo.slug}"] Error UID ${uid}:`, errMsg.message);
      }
    }
  } catch (errConn) {
    console.warn(`⚠️  [IMAP Dojo "${dojo.slug}"] Sin conexión temporal: ${errConn.message}`);
  } finally {
    if (lock) lock.release();
    try {
      await client.logout();
    } catch {
      try {
        client.close();
      } catch {
        // Ignorar
      }
    }
  }
}

async function revisarCorreosNoLeidosBuzonMaestro(client) {
  let lock;
  try {
    lock = await client.getMailboxLock('INBOX');
    const uidsNoLeidos = await client.search({ seen: false }, { uid: true });
    if (!uidsNoLeidos || uidsNoLeidos.length === 0) return;

    for (const uid of uidsNoLeidos) {
      try {
        const mensaje = await client.fetchOne(uid, { source: true }, { uid: true });
        if (!mensaje?.source) continue;

        const parsedMail = await simpleParser(mensaje.source);
        const destinatarios = extraerDireccionesDestinatario(parsedMail);
        const dojo = await resolverDojoPorDestinatarios(destinatarios);

        if (!dojo) {
          await client.messageFlagsAdd(uid, ['\\Seen'], { uid: true });
          continue;
        }

        const textoCorreo = String(parsedMail.text || parsedMail.html || '').trim();
        if (!textoCorreo) {
          await client.messageFlagsAdd(uid, ['\\Seen'], { uid: true });
          continue;
        }

        const resultado = await procesarNotificacionBancariaDojo(dojo, {
          textoCorreo,
          asunto: parsedMail.subject || '',
          remitenteEmail: parsedMail.from?.text || '',
          fechaRecibido: parsedMail.date,
        });

        await client.messageFlagsAdd(uid, ['\\Seen'], { uid: true });

        if (resultado.procesado) {
          const cant = resultado.conciliacion?.totalConciliados ?? 0;
          console.log(
            `✅ [IMAP Maestro -> ${dojo.slug}] Op #${resultado.movimiento.numeroOperacion} | Conciliadas: ${cant}`
          );
        }
      } catch (errMsg) {
        console.error(`❌ [IMAP Maestro] Error UID ${uid}:`, errMsg.message);
      }
    }
  } finally {
    if (lock) lock.release();
  }
}

/**
 * Inicia el lector IMAP multi-dojo gratuito:
 * 1. Revisa periódicamente los correos propios configurados por cada Dojo en base de datos (`imapUser` + `imapPassEncrypted`).
 * 2. Opcionalmente escucha el buzón maestro `.env` (`IMAP_USER` + `IMAP_PASS`) si está configurado.
 */
export function iniciarImapListener() {
  // 1. Ciclo automático de correos propios configurados por cada Dojo (100% gratis)
  let revisandoDojos = false;
  const cicloDojosPropios = async () => {
    if (revisandoDojos) return;
    revisandoDojos = true;
    try {
      const dojosConImap = await prisma.dojo.findMany({
        where: {
          activo: true,
          imapUser: { not: null },
          imapPassEncrypted: { not: null },
        },
      });
      for (const dojo of dojosConImap) {
        await revisarBuzonPropioDeDojo(dojo);
      }
    } catch (err) {
      console.error('⚠️  [IMAP Dojos] Error en barrido:', err.message);
    } finally {
      revisandoDojos = false;
    }
  };

  setTimeout(cicloDojosPropios, 8000).unref();
  setInterval(cicloDojosPropios, INTERVALO_REVISION_DOJOS_MS).unref();

  // 2. Buzón maestro opcional desde .env
  const imapUser = (process.env.IMAP_USER || '').trim();
  const imapPass = (process.env.IMAP_PASS || '').trim();

  if (!imapUser || !imapPass) {
    console.log(
      '📨 [IMAP] Modo gratuito por Dojo activo (cada academia puede conectar su propio Gmail/Outlook desde Ajustes).'
    );
    return { activo: false, modoPorDojo: true };
  }

  const imapHost = (process.env.IMAP_HOST || 'imap.gmail.com').trim();
  const imapPort = Number.parseInt(process.env.IMAP_PORT || '993', 10) || 993;
  const imapSecure = process.env.IMAP_SECURE !== 'false';

  let procesandoCola = false;
  let timerRevision = null;

  const ejecutarBarridoMaestro = async (client) => {
    if (procesandoCola || !client?.usable) return;
    procesandoCola = true;
    try {
      await revisarCorreosNoLeidosBuzonMaestro(client);
    } finally {
      procesandoCola = false;
    }
  };

  const conectarMaestro = async () => {
    const client = new ImapFlow({
      host: imapHost,
      port: imapPort,
      secure: imapSecure,
      auth: { user: imapUser, pass: imapPass },
      logger: false,
    });

    client.on('error', (err) => console.error('⚠️  [IMAP Maestro]:', err.message));
    client.on('close', () => {
      if (timerRevision) clearInterval(timerRevision);
      setTimeout(conectarMaestro, REINTENTO_CONEXION_MS);
    });

    try {
      await client.connect();
      console.log(`📨 [IMAP Maestro] Conectado a ${imapHost}:${imapPort} (${imapUser})`);
      await ejecutarBarridoMaestro(client);
      client.on('exists', () => ejecutarBarridoMaestro(client));
      timerRevision = setInterval(() => ejecutarBarridoMaestro(client), INTERVALO_REVISION_GLOBAL_MS);
    } catch (err) {
      console.error(`❌ [IMAP Maestro] Error: ${err.message}. Reintentando...`);
      setTimeout(conectarMaestro, REINTENTO_CONEXION_MS);
    }
  };

  conectarMaestro();
  return { activo: true, modoPorDojo: true };
}
