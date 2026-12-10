import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import prisma from '../lib/prisma.js';
import {
  conciliarPagos,
  parsearNotificacionBancariaUniversal,
} from './conciliacion.service.js';

const INTERVALO_REVISION_MS = 60 * 1000;
const REINTENTO_CONEXION_MS = 30 * 1000;

/**
 * Extrae todas las direcciones de correo destinatarias posibles desde un email parseado por mailparser,
 * contemplando encabezados de reenvío automático de Gmail/Outlook (`Delivered-To`, `X-Forwarded-To`, `X-Original-To`).
 *
 * @param {import('mailparser').ParsedMail} parsedMail
 * @returns {string[]}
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

/**
 * Extrae posibles slugs de dojo desde direcciones con formato subaddressing (`pagos+tauro@dominio.com`
 * o `cuenta+gracie-palermo@gmail.com`) o prefijos (`pagos.tauro@dominio.com`).
 *
 * @param {string[]} direcciones
 * @returns {string[]}
 */
export function extraerSlugsDesdeDestinatarios(direcciones = []) {
  const slugs = new Set();

  for (const email of direcciones) {
    const limpio = String(email || '').trim().toLowerCase();
    // Formato estándar plus-addressing: cualquiercosa+slug@dominio
    const matchPlus = limpio.match(/^[^+@]+\+([a-z0-9-]+)@/);
    if (matchPlus?.[1]) {
      slugs.add(matchPlus[1]);
    }
    // Formato alternativo: pagos.slug@dominio o pagos-slug@dominio
    const matchPrefijo = limpio.match(/^pagos[._-]([a-z0-9-]+)@/);
    if (matchPrefijo?.[1]) {
      slugs.add(matchPrefijo[1]);
    }
  }

  return Array.from(slugs);
}

/**
 * Identifica a qué Dojo activo pertenece un correo entrante comparando destinatarios
 * contra `Dojo.emailReceptor` o el slug extraído de `+slug@`.
 *
 * @param {string[]} direcciones
 */
export async function resolverDojoPorDestinatarios(direcciones = []) {
  if (!direcciones.length) return null;

  // 1. Coincidencia exacta con Dojo.emailReceptor configurado
  const dojoPorEmail = await prisma.dojo.findFirst({
    where: {
      activo: true,
      OR: direcciones.map((dir) => ({
        emailReceptor: { equals: dir, mode: 'insensitive' },
      })),
    },
  });

  if (dojoPorEmail) return dojoPorEmail;

  // 2. Coincidencia por slug extraído de `+slug@` (ej. pagos+tauro@tatamipay.app)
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

/**
 * Ejecuta la misma tubería de parseo bancario argentino, registro idempotente de MovimientoBancario
 * y conciliación automática (`conciliarPagos`) utilizada por `webhooks.controller.js`.
 */
export async function procesarNotificacionBancariaDojo(
  dojo,
  { textoCorreo, asunto = '', remitenteEmail = '', fechaRecibido }
) {
  const parsed = parsearNotificacionBancariaUniversal(textoCorreo, {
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

  const numeroOperacionFinal = String(parsed.numeroOperacion);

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
 * Revisa todos los mensajes no leídos (`UNSEEN`) en INBOX, enruta cada uno a su Dojo correspondiente,
 * ejecuta la conciliación automática y marca el correo como leído (`\Seen`).
 *
 * @param {ImapFlow} client
 */
async function revisarCorreosNoLeidos(client) {
  let lock;
  try {
    lock = await client.getMailboxLock('INBOX');
    const uidsNoLeidos = await client.search({ seen: false }, { uid: true });

    if (!uidsNoLeidos || uidsNoLeidos.length === 0) {
      return;
    }

    console.log(`📬 [IMAP] Procesando ${uidsNoLeidos.length} correo(s) no leído(s)...`);

    for (const uid of uidsNoLeidos) {
      try {
        const mensaje = await client.fetchOne(uid, { source: true, envelope: true }, { uid: true });
        if (!mensaje?.source) continue;

        const parsedMail = await simpleParser(mensaje.source);
        const destinatarios = extraerDireccionesDestinatario(parsedMail);
        const dojo = await resolverDojoPorDestinatarios(destinatarios);

        if (!dojo) {
          console.warn(
            `⚠️  [IMAP] UID ${uid} omitido: ningún Dojo activo coincide con destinatarios [${destinatarios.join(', ')}].`
          );
          // No lo marcamos leído o sí según política; marcarlo leído evita re-escanear spam infinitamente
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

        if (!resultado.procesado) {
          console.log(
            `ℹ️  [IMAP] UID ${uid} (${dojo.slug}): correo leído sin monto ARS bancario (${resultado.motivo}).`
          );
        } else {
          const cantConciliadas = resultado.conciliacion?.totalConciliados ?? 0;
          console.log(
            `✅ [IMAP] UID ${uid} -> Dojo "${dojo.nombre}" (${dojo.slug}) | Op #${resultado.movimiento.numeroOperacion} ($${resultado.movimiento.monto} ARS) | Conciliadas: ${cantConciliadas}`
          );
        }
      } catch (errMsg) {
        console.error(`❌ [IMAP] Error procesando correo UID ${uid}:`, errMsg.message);
      }
    }
  } finally {
    if (lock) {
      lock.release();
    }
  }
}

/**
 * Inicia el listener IMAP multi-dojo en segundo plano únicamente si `IMAP_USER` e `IMAP_PASS`
 * están configurados en `.env`. Nunca bloquea ni rompe el arranque de Express.
 */
export function iniciarImapListener() {
  const imapUser = (process.env.IMAP_USER || '').trim();
  const imapPass = (process.env.IMAP_PASS || '').trim();

  if (!imapUser || !imapPass) {
    console.log(
      'ℹ️  [IMAP] Lector de correos desactivado (configurá IMAP_USER e IMAP_PASS en .env para lectura automática).'
    );
    return { activo: false };
  }

  const imapHost = (process.env.IMAP_HOST || 'imap.gmail.com').trim();
  const imapPort = Number.parseInt(process.env.IMAP_PORT || '993', 10) || 993;
  const imapSecure = process.env.IMAP_SECURE !== 'false';

  let procesandoCola = false;
  let timerRevision = null;

  const ejecutarBarridoSeguro = async (client) => {
    if (procesandoCola || !client?.usable) return;
    procesandoCola = true;
    try {
      await revisarCorreosNoLeidos(client);
    } catch (err) {
      console.error('⚠️  [IMAP] Error durante revisión de bandeja:', err.message);
    } finally {
      procesandoCola = false;
    }
  };

  const conectarCiclo = async () => {
    const client = new ImapFlow({
      host: imapHost,
      port: imapPort,
      secure: imapSecure,
      auth: {
        user: imapUser,
        pass: imapPass,
      },
      logger: false,
    });

    client.on('error', (err) => {
      console.error('⚠️  [IMAP] Error de conexión:', err.message);
    });

    client.on('close', () => {
      if (timerRevision) clearInterval(timerRevision);
      console.warn(
        `🔄 [IMAP] Conexión cerrada. Reintentando en ${REINTENTO_CONEXION_MS / 1000}s...`
      );
      setTimeout(conectarCiclo, REINTENTO_CONEXION_MS);
    });

    try {
      await client.connect();
      console.log(`📨 [IMAP] Conectado a ${imapHost}:${imapPort} (${imapUser}) - Modo Multi-Dojo activo`);

      await ejecutarBarridoSeguro(client);

      client.on('exists', () => {
        ejecutarBarridoSeguro(client);
      });

      timerRevision = setInterval(() => {
        ejecutarBarridoSeguro(client);
      }, INTERVALO_REVISION_MS);
    } catch (err) {
      console.error(
        `❌ [IMAP] No se pudo conectar a ${imapHost}:${imapPort} (${err.message}). Reintentando en ${REINTENTO_CONEXION_MS / 1000}s...`
      );
      setTimeout(conectarCiclo, REINTENTO_CONEXION_MS);
    }
  };

  conectarCiclo();
  return { activo: true };
}
