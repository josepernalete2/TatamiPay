import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import prisma from '../lib/prisma.js';
import { decryptSecret } from '../utils/crypto.js';
import { conciliarPagos } from './conciliacion.service.js';
import { parsearCorreoBancario } from './parsers/index.js';

const INTERVALO_REVISION_GLOBAL_MS = 60 * 1000;
const INTERVALO_REVISION_DOJOS_MS = 90 * 1000;
const REINTENTO_CONEXION_MS = 30 * 1000;

// Registro en memoria de dojos pausados por error de autenticación (evita bucles infinitos en logs)
// Se reactiva automáticamente en cuanto cambien `imapHost`, `imapUser` o `imapPassEncrypted` en BD.
const dojosImapPausadosPorAuth = new Map();

function esErrorAutenticacionImap(err) {
  if (!err) return false;
  if (err.authenticationFailed === true) return true;
  const texto = `${err.responseText || ''} ${err.message || ''} ${err.code || ''}`;
  return /command failed|invalid credentials|authentication failed|application-specific password|login failed|bad credentials|web login required/i.test(
    texto
  );
}

function esModoReenvioAMaestro(dojo, correoMaestroEnv = '') {
  const emailRec = String(dojo?.emailReceptor || '').trim().toLowerCase();
  const imapUsr = String(dojo?.imapUser || '').trim().toLowerCase();
  const maestro = String(correoMaestroEnv || '').trim().toLowerCase();

  // Si usa dirección de reenvío genérica de TatamiPay (ej. pagos+slug@tatamipay.app)
  if (emailRec.endsWith('@tatamipay.app')) {
    return true;
  }

  if (!maestro || !maestro.includes('@')) return false;
  const [maestroLocal, maestroDominio] = maestro.split('@');

  const coincideConMaestro = (dir) => {
    if (!dir) return false;
    if (dir === maestro) return true;
    // Ej: tatamipay.pagos+slug@gmail.com cuando el maestro es tatamipay.pagos@gmail.com
    return dir.startsWith(`${maestroLocal}+`) && dir.endsWith(`@${maestroDominio}`);
  };

  return coincideConMaestro(emailRec) || coincideConMaestro(imapUsr);
}

/**
 * Determina si un dojo debe abrir su propia conexión IMAP individual:
 * requiere `imapHost`, `imapUser` e `imapPassEncrypted` válidos y NO estar en modo reenvío al IMAP Maestro.
 */
export function debeUsarImapIndividual(dojo, correoMaestroEnv = process.env.IMAP_USER || '') {
  if (!dojo) return false;
  const host = String(dojo.imapHost || '').trim();
  const user = String(dojo.imapUser || '').trim();
  const passEnc = String(dojo.imapPassEncrypted || '').trim();

  if (!host || !user || !passEnc) return false;
  if (esModoReenvioAMaestro(dojo, correoMaestroEnv)) return false;
  return true;
}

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

  client.on('error', () => {
    // Evitar unhandled error event durante prueba de conexión
  });

  try {
    await client.connect();
    if (!client.usable) {
      throw new Error('La conexión IMAP se cerró antes de consultar la bandeja.');
    }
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
async function revisarBuzonPropioDeDojo(dojo, correoMaestroEnv = '') {
  if (!debeUsarImapIndividual(dojo, correoMaestroEnv)) return;

  const huellaCredenciales = `${dojo.imapHost}|${dojo.imapUser}|${dojo.imapPassEncrypted}`;
  if (dojosImapPausadosPorAuth.get(dojo.id) === huellaCredenciales) {
    return;
  }

  const passwordReal = decryptSecret(dojo.imapPassEncrypted);
  if (!passwordReal) return;

  const client = new ImapFlow({
    host: String(dojo.imapHost).trim(),
    port: dojo.imapPort || 993,
    secure: true,
    auth: {
      user: String(dojo.imapUser).trim(),
      pass: passwordReal,
    },
    logger: false,
    connectionTimeout: 15000,
  });

  client.on('error', () => {
    // Evitar crash no capturado por Socket timeout / NoConnection
  });
  client.on('close', () => {
    // Cierre limpio del socket por ciclo
  });

  let lock;
  try {
    await client.connect();
    if (!client.usable) return;

    // Si conectó bien, limpiar cualquier pausa previa
    dojosImapPausadosPorAuth.delete(dojo.id);
    lock = await client.getMailboxLock('INBOX');
    if (!client.usable) return;

    // Revisar solo correos no leídos de los últimos 3 días para rapidez y seguridad
    const haceTresDias = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const uids = await client.search({ seen: false, since: haceTresDias }, { uid: true });

    if (!uids || uids.length === 0) return;

    // Procesar como máximo los 20 más recientes por ciclo
    const lote = uids.slice(-20);

    for (const uid of lote) {
      if (!client.usable) break;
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
        if (resultado.procesado && client.usable) {
          await client.messageFlagsAdd(uid, ['\\Seen'], { uid: true });
          const cant = resultado.conciliacion?.totalConciliados ?? 0;
          console.log(
            `✅ [IMAP Dojo "${dojo.slug}"] Op #${resultado.movimiento.numeroOperacion} (${resultado.movimiento.moneda} ${resultado.movimiento.monto}) | Conciliadas: ${cant}`
          );
        }
      } catch (errMsg) {
        if (errMsg?.code === 'NoConnection' || /socket timeout|connection not available/i.test(errMsg?.message || '')) {
          break;
        }
        console.error(`⚠️  [IMAP Dojo "${dojo.slug}"] Error UID ${uid}:`, errMsg.message);
      }
    }
  } catch (errConn) {
    if (esErrorAutenticacionImap(errConn)) {
      dojosImapPausadosPorAuth.set(dojo.id, huellaCredenciales);
      console.warn(
        `⚠️  [IMAP Dojo "${dojo.slug}"] Error de autenticación en ${dojo.imapUser}. Revisá la Contraseña de Aplicación (16 letras) en Ajustes o usá el reenvío al correo maestro. Se pausan los reintentos automáticos hasta que actualices las credenciales.`
      );
    } else {
      console.warn(`⚠️  [IMAP Dojo "${dojo.slug}"] Sin conexión temporal: ${errConn.message}`);
    }
  } finally {
    if (lock) {
      try {
        lock.release();
      } catch {
        // Ignorar si la conexión ya cayó
      }
    }
    try {
      if (client.usable) {
        await client.logout();
      } else {
        client.close();
      }
    } catch {
      try {
        client.close();
      } catch {
        // Ignorar
      }
    }
  }
}

function esErrorConexionImap(err) {
  if (!err) return false;
  const texto = `${err.code || ''} ${err.message || ''}`;
  return /NoConnection|ETIMEDOUT|ECONNRESET|EPIPE|socket timeout|connection not available|connection closed/i.test(
    texto
  );
}

async function revisarCorreosNoLeidosBuzonMaestro(client) {
  if (!client || client.usable !== true) {
    return { reconectar: true };
  }

  let lock;
  try {
    lock = await client.getMailboxLock('INBOX');
    if (client.usable !== true) return { reconectar: true };

    const uidsNoLeidos = await client.search({ seen: false }, { uid: true });
    if (!uidsNoLeidos || uidsNoLeidos.length === 0) return { reconectar: false };

    for (const uid of uidsNoLeidos) {
      if (client.usable !== true) return { reconectar: true };
      try {
        const mensaje = await client.fetchOne(uid, { source: true }, { uid: true });
        if (!mensaje?.source) continue;

        const parsedMail = await simpleParser(mensaje.source);
        const destinatarios = extraerDireccionesDestinatario(parsedMail);
        const dojo = await resolverDojoPorDestinatarios(destinatarios);

        if (!dojo) {
          if (client.usable === true) {
            await client.messageFlagsAdd(uid, ['\\Seen'], { uid: true });
          }
          continue;
        }

        const textoCorreo = String(parsedMail.text || parsedMail.html || '').trim();
        if (!textoCorreo) {
          if (client.usable === true) {
            await client.messageFlagsAdd(uid, ['\\Seen'], { uid: true });
          }
          continue;
        }

        const resultado = await procesarNotificacionBancariaDojo(dojo, {
          textoCorreo,
          asunto: parsedMail.subject || '',
          remitenteEmail: parsedMail.from?.text || '',
          fechaRecibido: parsedMail.date,
        });

        if (client.usable === true) {
          await client.messageFlagsAdd(uid, ['\\Seen'], { uid: true });
        }

        if (resultado.procesado) {
          const cant = resultado.conciliacion?.totalConciliados ?? 0;
          console.log(
            `✅ [IMAP Maestro -> ${dojo.slug}] Op #${resultado.movimiento.numeroOperacion} | Conciliadas: ${cant}`
          );
        }
      } catch (errMsg) {
        if (esErrorConexionImap(errMsg)) {
          return { reconectar: true };
        }
        console.error(`❌ [IMAP Maestro] Error UID ${uid}:`, errMsg.message);
      }
    }
    return { reconectar: false };
  } catch (err) {
    if (esErrorConexionImap(err)) {
      return { reconectar: true };
    }
    console.warn(`⚠️  [IMAP Maestro] Error al revisar bandeja: ${err.message}`);
    return { reconectar: false };
  } finally {
    if (lock) {
      try {
        lock.release();
      } catch {
        // Ignorar si el socket ya se cerró
      }
    }
  }
}

/**
 * Inicia el lector IMAP multi-dojo gratuito:
 * 1. Revisa periódicamente los correos propios configurados por cada Dojo en base de datos (`imapUser` + `imapPassEncrypted`).
 * 2. Opcionalmente escucha el buzón maestro `.env` (`IMAP_USER` + `IMAP_PASS`) si está configurado.
 */
export function iniciarImapListener() {
  const imapUser = (process.env.IMAP_USER || '').trim();
  const imapPass = (process.env.IMAP_PASS || '').trim();

  // 1. Ciclo automático de correos propios configurados por cada Dojo (solo si NO usan reenvío al maestro)
  let revisandoDojos = false;
  const cicloDojosPropios = async () => {
    if (revisandoDojos) return;
    revisandoDojos = true;
    try {
      const dojosConImap = await prisma.dojo.findMany({
        where: {
          activo: true,
          imapHost: { not: null },
          imapUser: { not: null },
          imapPassEncrypted: { not: null },
        },
      });
      for (const dojo of dojosConImap) {
        await revisarBuzonPropioDeDojo(dojo, imapUser);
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
  let timerReconexion = null;
  let clienteActivo = null;
  let maestroPausadoPorAuth = false;

  const limpiarTimersMaestro = () => {
    if (timerRevision) {
      clearInterval(timerRevision);
      timerRevision = null;
    }
    if (timerReconexion) {
      clearTimeout(timerReconexion);
      timerReconexion = null;
    }
  };

  const programarReconexionMaestro = () => {
    if (maestroPausadoPorAuth) return;
    if (timerRevision) {
      clearInterval(timerRevision);
      timerRevision = null;
    }
    if (timerReconexion) return; // Ya hay una reconexión programada

    timerReconexion = setTimeout(() => {
      timerReconexion = null;
      conectarMaestro().catch(() => {});
    }, REINTENTO_CONEXION_MS);
    timerReconexion.unref();
  };

  const ejecutarBarridoMaestro = async (client) => {
    if (procesandoCola) return;
    if (!client || client.usable !== true) {
      programarReconexionMaestro();
      return;
    }

    procesandoCola = true;
    try {
      const res = await revisarCorreosNoLeidosBuzonMaestro(client);
      if (res?.reconectar) {
        programarReconexionMaestro();
      }
    } catch (err) {
      if (esErrorConexionImap(err)) {
        programarReconexionMaestro();
      } else {
        console.warn('⚠️  [IMAP Maestro] Error en barrido:', err.message);
      }
    } finally {
      procesandoCola = false;
    }
  };

  const conectarMaestro = async () => {
    if (maestroPausadoPorAuth) return;
    limpiarTimersMaestro();

    if (clienteActivo) {
      try {
        clienteActivo.close();
      } catch {
        // Ignorar
      }
      clienteActivo = null;
    }

    const client = new ImapFlow({
      host: imapHost,
      port: imapPort,
      secure: imapSecure,
      auth: { user: imapUser, pass: imapPass },
      logger: false,
      connectionTimeout: 15000,
    });
    clienteActivo = client;

    client.on('error', (err) => {
      if (esErrorAutenticacionImap(err)) return;
      if (esErrorConexionImap(err)) {
        console.warn(`⚠️  [IMAP Maestro] Desconexión temporal (${err.message}). Reconectando en 30s...`);
        programarReconexionMaestro();
      } else {
        console.error('⚠️  [IMAP Maestro]:', err.message);
      }
    });

    client.on('close', () => {
      if (clienteActivo === client) {
        clienteActivo = null;
        programarReconexionMaestro();
      }
    });

    try {
      await client.connect();
      if (client.usable !== true) {
        programarReconexionMaestro();
        return;
      }
      console.log(`📨 [IMAP Maestro] Conectado a ${imapHost}:${imapPort} (${imapUser})`);
      await ejecutarBarridoMaestro(client);
      client.on('exists', () => {
        ejecutarBarridoMaestro(client).catch(() => {});
      });
      timerRevision = setInterval(() => {
        ejecutarBarridoMaestro(client).catch(() => {});
      }, INTERVALO_REVISION_GLOBAL_MS);
      timerRevision.unref();
    } catch (err) {
      if (esErrorAutenticacionImap(err)) {
        maestroPausadoPorAuth = true;
        limpiarTimersMaestro();
        console.error(
          `❌ [IMAP Maestro] Credenciales rechazadas para ${imapUser}. Revisá la Contraseña de Aplicación (IMAP_PASS) en .env. Se detienen los reintentos para no saturar los logs.`
        );
      } else {
        console.warn(`⚠️  [IMAP Maestro] Sin conexión (${err.message}). Reintentando en 30s...`);
        programarReconexionMaestro();
      }
    }
  };

  conectarMaestro().catch(() => {});
  return { activo: true, modoPorDojo: true };
}
