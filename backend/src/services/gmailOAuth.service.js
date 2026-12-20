import jwt from 'jsonwebtoken';
import { google } from 'googleapis';
import prisma from '../lib/prisma.js';
import { decryptSecret, encryptSecret } from '../utils/crypto.js';
import { getJwtSecret } from '../middlewares/auth.middleware.js';
import { conciliarPagos } from './conciliacion.service.js';
import { parsearCorreoBancario } from './parsers/index.js';

const GMAIL_READONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const GMAIL_SCOPES = [
  GMAIL_READONLY_SCOPE,
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

const QUERY_BANCOS_GMAIL =
  '(transferencia OR "pago movil" OR acreditacion OR "mercado pago" OR banesco OR mercantil OR provincial OR bancamiga OR bdv OR galicia OR brubank OR santander OR uala)';

// Caché en memoria de messageIds ya procesados para evitar reprocesar correos dentro del mismo ciclo
const mensajesProcesadosPorDojo = new Map();

export function esGoogleOAuthConfigurado() {
  return Boolean(
    (process.env.GOOGLE_CLIENT_ID || '').trim() &&
      (process.env.GOOGLE_CLIENT_SECRET || '').trim()
  );
}

function crearOAuth2Client() {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const redirectUri = (
    process.env.GOOGLE_REDIRECT_URI ||
    `http://localhost:${process.env.PORT || 4000}/api/dojos/gmail/callback`
  ).trim();

  if (!clientId || !clientSecret) {
    throw new Error(
      'Google OAuth no está configurado todavía en el servidor (faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET).'
    );
  }

  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

function firmarStateOAuth(dojoId) {
  return jwt.sign({ dojoId, purpose: 'gmail_oauth' }, getJwtSecret(), { expiresIn: '15m' });
}

export function verificarStateOAuth(state) {
  if (!state || typeof state !== 'string') {
    throw new Error('Parámetro state ausente o inválido.');
  }
  const payload = jwt.verify(state, getJwtSecret());
  if (!payload?.dojoId || payload?.purpose !== 'gmail_oauth') {
    throw new Error('El parámetro state de Google OAuth no es válido.');
  }
  return String(payload.dojoId);
}

/**
 * Genera la URL de autorización de Google OAuth 2.0 (solo lectura de Gmail + email del usuario).
 */
export function generarUrlAutorizacion(dojoId) {
  if (!dojoId) {
    throw new Error('Se requiere el identificador del dojo para iniciar la conexión con Google.');
  }
  const oauth2Client = crearOAuth2Client();
  const state = firmarStateOAuth(dojoId);

  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: true,
    scope: GMAIL_SCOPES,
    state,
  });
}

/**
 * Procesa el callback de Google OAuth, cifra los tokens con AES-256-GCM y guarda la conexión en el Dojo.
 */
export async function procesarCallback(code, state) {
  if (!code) {
    throw new Error('Google no devolvió el código de autorización.');
  }

  const dojoId = verificarStateOAuth(state);
  const dojo = await prisma.dojo.findUnique({ where: { id: dojoId } });
  if (!dojo) {
    throw new Error('El dojo asociado a esta autorización no existe.');
  }

  const oauth2Client = crearOAuth2Client();
  const { tokens } = await oauth2Client.getToken(String(code));
  oauth2Client.setCredentials(tokens);

  // Validar estrictamente que el usuario marcó la casilla de lectura de correos (gmail.readonly)
  let scopesOtorgados = String(tokens.scope || '')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (scopesOtorgados.length === 0 && tokens.access_token) {
    try {
      const info = await oauth2Client.getTokenInfo(tokens.access_token);
      if (Array.isArray(info?.scopes)) {
        scopesOtorgados = info.scopes;
      }
    } catch {
      // Si getTokenInfo falla, continuamos con el arreglo vacío para que falle el chequeo de scope
    }
  }

  if (!scopesOtorgados.includes(GMAIL_READONLY_SCOPE)) {
    const err = new Error(
      'Falta el permiso de lectura de correos. Vuelve a conectar con Google y marca la casilla "Ver tus mensajes de correo electrónico".'
    );
    err.code = 'MISSING_GMAIL_SCOPE';
    throw err;
  }

  // Obtener correo de la cuenta autorizada
  let gmailEmail = null;
  try {
    const oauth2Api = google.oauth2({ version: 'v2', auth: oauth2Client });
    const { data } = await oauth2Api.userinfo.get();
    gmailEmail = data?.email ? String(data.email).trim().toLowerCase() : null;
  } catch {
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
    const { data } = await gmail.users.getProfile({ userId: 'me' });
    gmailEmail = data?.emailAddress ? String(data.emailAddress).trim().toLowerCase() : null;
  }

  const accessTokenEnc = tokens.access_token ? encryptSecret(tokens.access_token) : dojo.gmailAccessToken;
  const refreshTokenEnc = tokens.refresh_token
    ? encryptSecret(tokens.refresh_token)
    : dojo.gmailRefreshToken;
  const tokenExpiry = tokens.expiry_date ? new Date(tokens.expiry_date) : null;

  await prisma.dojo.update({
    where: { id: dojo.id },
    data: {
      gmailConectado: true,
      gmailEmail,
      gmailAccessToken: accessTokenEnc,
      gmailRefreshToken: refreshTokenEnc,
      gmailTokenExpiry: tokenExpiry,
      ...(gmailEmail ? { emailReceptor: gmailEmail } : {}),
    },
  });

  return {
    dojoId: dojo.id,
    slug: dojo.slug,
    gmailEmail,
  };
}

/**
 * Desconecta la cuenta de Gmail de un dojo, revoca el token en Google (best-effort) y limpia la BD.
 */
export async function desconectarGmail(dojoId) {
  const dojo = await prisma.dojo.findUnique({ where: { id: dojoId } });
  if (!dojo) {
    throw new Error('Dojo no encontrado.');
  }

  if (esGoogleOAuthConfigurado()) {
    try {
      const oauth2Client = crearOAuth2Client();
      const tokenARevocar =
        decryptSecret(dojo.gmailRefreshToken) || decryptSecret(dojo.gmailAccessToken);
      if (tokenARevocar) {
        await oauth2Client.revokeToken(tokenARevocar);
      }
    } catch {
      // Continuar con limpieza local aunque Google ya haya expirado/revocado el token
    }
  }

  await prisma.dojo.update({
    where: { id: dojo.id },
    data: {
      gmailConectado: false,
      gmailEmail: null,
      gmailAccessToken: null,
      gmailRefreshToken: null,
      gmailTokenExpiry: null,
    },
  });

  mensajesProcesadosPorDojo.delete(dojo.id);

  return { ok: true, dojoId: dojo.id };
}

function decodificarBase64Url(data = '') {
  if (!data) return '';
  const base64 = String(data).replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(base64, 'base64').toString('utf8');
}

function extraerCuerpoMensajeGmail(payload) {
  if (!payload) return '';

  // Buscar text/plain recursivamente primero
  const buscarPorMime = (part, mimeTarget) => {
    if (!part) return null;
    if (part.mimeType === mimeTarget && part.body?.data) {
      return decodificarBase64Url(part.body.data);
    }
    if (Array.isArray(part.parts)) {
      for (const sub of part.parts) {
        const encontrado = buscarPorMime(sub, mimeTarget);
        if (encontrado) return encontrado;
      }
    }
    return null;
  };

  const textoPlano = buscarPorMime(payload, 'text/plain');
  if (textoPlano && textoPlano.trim()) return textoPlano;

  const textoHtml = buscarPorMime(payload, 'text/html');
  if (textoHtml && textoHtml.trim()) return textoHtml;

  if (payload.body?.data) {
    return decodificarBase64Url(payload.body.data);
  }

  return '';
}

function obtenerHeaderGmail(headers = [], nombre) {
  const target = nombre.toLowerCase();
  const found = headers.find((h) => String(h.name || '').toLowerCase() === target);
  return found?.value ? String(found.value) : '';
}

async function sincronizarDojoGmail(dojo) {
  const accessToken = decryptSecret(dojo.gmailAccessToken);
  const refreshToken = decryptSecret(dojo.gmailRefreshToken);

  if (!accessToken && !refreshToken) {
    return { dojoId: dojo.id, correosLeidos: 0, correosProcesados: 0, cuotasConciliadas: 0 };
  }

  const oauth2Client = crearOAuth2Client();
  oauth2Client.setCredentials({
    access_token: accessToken || undefined,
    refresh_token: refreshToken || undefined,
    expiry_date: dojo.gmailTokenExpiry ? new Date(dojo.gmailTokenExpiry).getTime() : undefined,
  });

  // Persistir automáticamente si Google refresca el access_token
  oauth2Client.on('tokens', async (nuevosTokens) => {
    try {
      const updateData = {};
      if (nuevosTokens.access_token) {
        updateData.gmailAccessToken = encryptSecret(nuevosTokens.access_token);
      }
      if (nuevosTokens.refresh_token) {
        updateData.gmailRefreshToken = encryptSecret(nuevosTokens.refresh_token);
      }
      if (nuevosTokens.expiry_date) {
        updateData.gmailTokenExpiry = new Date(nuevosTokens.expiry_date);
      }
      if (Object.keys(updateData).length > 0) {
        await prisma.dojo.update({ where: { id: dojo.id }, data: updateData });
      }
    } catch {
      // No interrumpir flujo si falla el guardado asíncrono
    }
  });

  // Forzar refresh preventivo si ya expiró o vence en menos de 2 minutos
  const expTs = dojo.gmailTokenExpiry ? new Date(dojo.gmailTokenExpiry).getTime() : 0;
  if (!accessToken || (expTs > 0 && expTs <= Date.now() + 2 * 60 * 1000)) {
    const { token } = await oauth2Client.getAccessToken();
    if (token) {
      await prisma.dojo.update({
        where: { id: dojo.id },
        data: {
          gmailAccessToken: encryptSecret(token),
          ...(oauth2Client.credentials?.expiry_date
            ? { gmailTokenExpiry: new Date(oauth2Client.credentials.expiry_date) }
            : {}),
        },
      });
    }
  }

  const gmail = google.gmail({ version: 'v1', auth: oauth2Client });

  const ahora = new Date();
  const desdeMs = dojo.gmailUltimoChequeo
    ? Math.max(0, new Date(dojo.gmailUltimoChequeo).getTime() - 60 * 1000)
    : ahora.getTime() - 24 * 60 * 60 * 1000;
  const afterEpochSeg = Math.floor(desdeMs / 1000);

  const q = `after:${afterEpochSeg} ${QUERY_BANCOS_GMAIL}`;
  const listRes = await gmail.users.messages.list({
    userId: 'me',
    q,
    maxResults: 30,
  });

  const mensajes = listRes.data?.messages || [];
  let cacheIds = mensajesProcesadosPorDojo.get(dojo.id);
  if (!cacheIds) {
    cacheIds = new Set();
    mensajesProcesadosPorDojo.set(dojo.id, cacheIds);
  }
  if (cacheIds.size > 500) cacheIds.clear();

  let correosProcesados = 0;
  let cuotasConciliadas = 0;

  for (const item of mensajes) {
    const messageId = item.id;
    if (!messageId || cacheIds.has(messageId)) continue;

    try {
      const msgRes = await gmail.users.messages.get({
        userId: 'me',
        id: messageId,
        format: 'full',
      });

      const payload = msgRes.data?.payload;
      const headers = payload?.headers || [];
      const remitenteEmail = obtenerHeaderGmail(headers, 'From');
      const asunto = obtenerHeaderGmail(headers, 'Subject');
      const fechaHeader = obtenerHeaderGmail(headers, 'Date');
      const fechaRecibido = fechaHeader
        ? new Date(fechaHeader)
        : msgRes.data?.internalDate
          ? new Date(Number(msgRes.data.internalDate))
          : ahora;

      const cuerpo = extraerCuerpoMensajeGmail(payload) || msgRes.data?.snippet || '';
      if (!cuerpo.trim()) {
        cacheIds.add(messageId);
        continue;
      }

      const parsed = parsearCorreoBancario(cuerpo, {
        pais: dojo.pais,
        moneda: dojo.moneda,
        asunto,
        remitenteEmail,
        fechaRecibido,
      });

      if (parsed.monto === null || parsed.monto <= 0) {
        cacheIds.add(messageId);
        continue;
      }

      // Evitar duplicados por numeroOperacion o por messageId de Gmail
      const numeroOperacionFinal = parsed.numeroOperacionAutogenerado
        ? `GMAIL-${messageId}`
        : String(parsed.referencia || parsed.numeroOperacion);

      const yaExiste = await prisma.movimientoBancario.findUnique({
        where: {
          dojoId_numeroOperacion: {
            dojoId: dojo.id,
            numeroOperacion: numeroOperacionFinal,
          },
        },
      });

      if (!yaExiste) {
        await prisma.movimientoBancario.create({
          data: {
            dojoId: dojo.id,
            bancoOrigen: parsed.bancoOrigen,
            moneda: parsed.moneda || dojo.moneda || 'USD',
            monto: parsed.monto,
            remitenteNombre: parsed.remitenteNombre,
            remitenteCuitCuil: parsed.remitenteCuitCuil,
            numeroOperacion: numeroOperacionFinal,
            fechaAcreditacion: parsed.fechaAcreditacion || fechaRecibido,
            rawTextoCorreo: `[GMAIL_ID:${messageId}]\n${cuerpo}`,
            conciliado: false,
          },
        });
        correosProcesados += 1;
      }

      const resConc = await conciliarPagos(dojo.id);
      cuotasConciliadas += resConc.totalConciliados || 0;
      cacheIds.add(messageId);
    } catch (errMsg) {
      console.warn(`⚠️  [Gmail API Dojo "${dojo.slug}"] Error mensaje ${messageId}: ${errMsg.message}`);
    }
  }

  await prisma.dojo.update({
    where: { id: dojo.id },
    data: { gmailUltimoChequeo: ahora },
  });

  return {
    dojoId: dojo.id,
    slug: dojo.slug,
    correosLeidos: mensajes.length,
    correosProcesados,
    cuotasConciliadas,
  };
}

/**
 * Sincroniza correos bancarios mediante Gmail API para todos los dojos con `gmailConectado: true`
 * (o solo para `dojoIdOpcional` si se pasa).
 */
export async function sincronizarCorreosGmail(dojoIdOpcional) {
  if (!esGoogleOAuthConfigurado()) {
    return {
      ok: false,
      motivo: 'GOOGLE_OAUTH_NO_CONFIGURADO',
      dojosRevisados: 0,
      correosLeidos: 0,
      correosProcesados: 0,
      cuotasConciliadas: 0,
    };
  }

  const dojos = await prisma.dojo.findMany({
    where: {
      activo: true,
      gmailConectado: true,
      ...(dojoIdOpcional ? { id: dojoIdOpcional } : {}),
    },
  });

  if (dojos.length === 0) {
    return {
      ok: true,
      dojosRevisados: 0,
      correosLeidos: 0,
      correosProcesados: 0,
      cuotasConciliadas: 0,
    };
  }

  let correosLeidos = 0;
  let correosProcesados = 0;
  let cuotasConciliadas = 0;

  for (const dojo of dojos) {
    try {
      const r = await sincronizarDojoGmail(dojo);
      correosLeidos += r.correosLeidos;
      correosProcesados += r.correosProcesados;
      cuotasConciliadas += r.cuotasConciliadas;
    } catch (err) {
      console.warn(`⚠️  [Gmail API Dojo "${dojo.slug}"] Error de sincronización: ${err.message}`);
    }
  }

  return {
    ok: true,
    dojosRevisados: dojos.length,
    correosLeidos,
    correosProcesados,
    cuotasConciliadas,
  };
}
