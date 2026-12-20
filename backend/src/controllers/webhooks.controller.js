import prisma from '../lib/prisma.js';
import { conciliarPagos } from '../services/conciliacion.service.js';
import { parsearCorreoBancario } from '../services/parsers/index.js';

/**
 * POST /api/webhooks/email-banco/:slugDojo
 * Recibe un correo entrante (texto plano o JSON de proveedores como SendGrid, Mailgun, Postmark o reenvío IMAP),
 * extrae los datos bancarios argentinos, registra el MovimientoBancario y dispara conciliarPagos().
 */
export async function recibirEmailBancoWebhook(req, res, next) {
  try {
    const webhookSecretConfigurado = (process.env.WEBHOOK_SECRET || '').trim();
    if (webhookSecretConfigurado) {
      const secretRecibido = String(req.headers['x-webhook-secret'] || '').trim();
      if (secretRecibido !== webhookSecretConfigurado) {
        return res.status(401).json({
          ok: false,
          error: 'Header x-webhook-secret inválido o ausente.',
        });
      }
    }

    const { dojo } = req;

    let textoCorreo = '';
    let asunto = '';
    let remitenteEmail = '';
    let fechaRecibido;

    if (typeof req.body === 'string') {
      textoCorreo = req.body;
    } else if (req.body && typeof req.body === 'object') {
      textoCorreo =
        req.body.textoCorreo ||
        req.body.rawTextoCorreo ||
        req.body.cuerpo ||
        req.body.text ||
        req.body.message ||
        req.body.content ||
        req.body.body ||
        req.body.html ||
        '';
      asunto = req.body.asunto || req.body.subject || req.body.title || '';
      remitenteEmail =
        req.body.remitenteEmail || req.body.remitente || req.body.from || req.body.sender || '';
      fechaRecibido = req.body.fechaRecibido || req.body.date || req.body.timestamp || undefined;
    }

    if (!textoCorreo || !String(textoCorreo).trim()) {
      return res.status(400).json({
        ok: false,
        error:
          'Debe enviar el cuerpo del correo bancario en `textoCorreo` (JSON) o como `text/plain`.',
      });
    }

    const parsed = parsearCorreoBancario(textoCorreo, {
      pais: dojo.pais,
      moneda: dojo.moneda,
      asunto,
      remitenteEmail,
      fechaRecibido,
    });

    if (parsed.monto === null || parsed.monto <= 0) {
      return res.status(422).json({
        ok: false,
        error:
          'No se pudo detectar un monto válido dentro del correo bancario recibido.',
        datosExtraidosParciales: parsed,
      });
    }

    // Permitir overrides opcionales si el integrador ya envía algún metadato pre-procesado
    const numeroOperacionFinal =
      (typeof req.body === 'object' && req.body?.numeroOperacion) ||
      parsed.referencia ||
      parsed.numeroOperacion;
    const bancoOrigenFinal =
      (typeof req.body === 'object' && req.body?.bancoOrigen) || parsed.bancoOrigen;

    // Verificar idempotencia (evitar duplicados por dojoId + numeroOperacion)
    const existente = await prisma.movimientoBancario.findUnique({
      where: {
        dojoId_numeroOperacion: {
          dojoId: dojo.id,
          numeroOperacion: String(numeroOperacionFinal),
        },
      },
    });

    if (existente) {
      const resultadoConciliacion = await conciliarPagos(dojo.id);
      const movimientoActualizado = await prisma.movimientoBancario.findUnique({
        where: { id: existente.id },
        include: {
          cuota: {
            include: { alumno: true },
          },
        },
      });

      return res.status(200).json({
        ok: true,
        duplicado: true,
        mensaje: `La operación ${numeroOperacionFinal} ya había sido registrada para ${dojo.nombre}.`,
        movimiento: formatearMovimiento(movimientoActualizado),
        conciliacion: resultadoConciliacion,
      });
    }

    const nuevoMovimiento = await prisma.movimientoBancario.create({
      data: {
        dojoId: dojo.id,
        bancoOrigen: bancoOrigenFinal,
        moneda: parsed.moneda || dojo.moneda || 'USD',
        monto: parsed.monto,
        remitenteNombre: parsed.remitenteNombre,
        remitenteCuitCuil: parsed.remitenteCuitCuil,
        numeroOperacion: String(numeroOperacionFinal),
        fechaAcreditacion: parsed.fechaAcreditacion,
        rawTextoCorreo: String(textoCorreo),
        conciliado: false,
      },
    });

    const resultadoConciliacion = await conciliarPagos(dojo.id);

    const movimientoFinal = await prisma.movimientoBancario.findUnique({
      where: { id: nuevoMovimiento.id },
      include: {
        cuota: {
          include: { alumno: true },
        },
      },
    });

    return res.status(201).json({
      ok: true,
      duplicado: false,
      mensaje: movimientoFinal.conciliado
        ? 'Notificación bancaria procesada y cuota conciliada automáticamente.'
        : 'Notificación bancaria registrada. Quedó pendiente de conciliación con una cuota.',
      datosParseados: {
        bancoOrigen: bancoOrigenFinal,
        moneda: parsed.moneda || dojo.moneda || 'USD',
        monto: parsed.monto,
        montoARS: parsed.monto,
        numeroOperacion: numeroOperacionFinal,
        remitenteNombre: parsed.remitenteNombre,
        remitenteCuitCuil: parsed.remitenteCuitCuil,
        fechaAcreditacion: parsed.fechaAcreditacion,
      },
      movimiento: formatearMovimiento(movimientoFinal),
      conciliacion: resultadoConciliacion,
    });
  } catch (error) {
    return next(error);
  }
}

function formatearMovimiento(mov) {
  if (!mov) return null;
  return {
    ...mov,
    monto: Number(mov.monto),
    cuota: mov.cuota
      ? {
          ...mov.cuota,
          montoEsperado: Number(mov.cuota.montoEsperado),
        }
      : null,
  };
}
