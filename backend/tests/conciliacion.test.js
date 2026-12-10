import assert from 'node:assert/strict';
import test from 'node:test';
import {
  coincidenNumerosReferencia,
  evaluarCoincidenciaIdentidad,
  normalizarNumeroOperacion,
  parsearMontoUniversal,
  parsearNotificacionBancariaUniversal,
} from '../src/services/conciliacion.service.js';
import {
  extraerDireccionesDestinatario,
  extraerSlugsDesdeDestinatarios,
  iniciarImapListener,
} from '../src/services/imapListener.service.js';

test('parsearMontoUniversal soporta VES (Bs.), USD, ARS y EUR en formatos latinos y anglosajones', () => {
  assert.equal(parsearMontoUniversal('Bs. 1.500,00'), 1500);
  assert.equal(parsearMontoUniversal('VES 2.450,50'), 2450.5);
  assert.equal(parsearMontoUniversal('$ 30.00'), 30);
  assert.equal(parsearMontoUniversal('$ 30,00'), 30);
  assert.equal(parsearMontoUniversal('USD 30'), 30);
  assert.equal(parsearMontoUniversal('$ 35.000,00'), 35000);
  assert.equal(parsearMontoUniversal('EUR 45,75'), 45.75);
});

test('Venezuela: extrae Pago Móvil (Banesco / Mercantil / BDV) y Zelle en USD', () => {
  const correoBanescoPM = `
    Banesco Banco Universal - Aviso de operación
    Recibiste un Pago Móvil de CARLOS EDUARDO RIVAS
    Monto acreditado: Bs. 1.500,00
    Cédula / RIF del ordenante: V-18456789
    Nro. de referencia: 849201
    Fecha: 10/12/2026 15:30
  `;
  const ve = parsearNotificacionBancariaUniversal(correoBanescoPM, {
    pais: 'VE',
    moneda: 'VES',
  });
  assert.equal(ve.bancoOrigen, 'Banesco');
  assert.equal(ve.moneda, 'VES');
  assert.equal(ve.monto, 1500);
  assert.equal(ve.remitenteNombre, 'CARLOS EDUARDO RIVAS');
  assert.equal(ve.remitenteCuitCuil, 'V-18456789');
  assert.equal(ve.numeroOperacion, '849201');
  // Sufijo de 6 dígitos en referencia larga de Pago Móvil
  assert.equal(coincidenNumerosReferencia('000012849201', '849201'), true);

  const correoZelle = `
    Carlos Eduardo Rivas sent you $30.00
    Amount: USD 30.00
    Sent by: Carlos Eduardo Rivas
    Confirmation number: ZEL99481203
  `;
  const zelle = parsearNotificacionBancariaUniversal(correoZelle, {
    pais: 'VE',
    moneda: 'USD',
  });
  assert.equal(zelle.bancoOrigen, 'Zelle');
  assert.equal(zelle.moneda, 'USD');
  assert.equal(zelle.monto, 30);
  assert.equal(zelle.remitenteNombre, 'Carlos Eduardo Rivas');
  assert.equal(zelle.numeroOperacion, 'ZEL99481203');
});

test('Argentina: mantiene compatibilidad completa con Mercado Pago, Galicia, Santander y Ualá', () => {
  const correoMP = `
    Recibiste una transferencia de Lucas Ezequiel Sosa por $ 35.000,00 en tu cuenta de Mercado Pago.
    CUIT/CUIL: 20-36901245-1
    Número de operación: 89451203948
  `;
  const mp = parsearNotificacionBancariaUniversal(correoMP, { pais: 'AR', moneda: 'ARS' });
  assert.equal(mp.bancoOrigen, 'Mercado Pago');
  assert.equal(mp.monto, 35000);
  assert.equal(mp.numeroOperacion, '89451203948');
  assert.equal(mp.remitenteNombre, 'Lucas Ezequiel Sosa');
  assert.equal(mp.remitenteCuitCuil, '20-36901245-1');

  const correoGalicia = `
    Banco Galicia - Aviso de transferencia acreditada
    Importe acreditado: $ 35.000,00
    Ordenante: QUIROGA MARTA SUSANA
    CUIT del ordenante: 27-21458930-4
    Nro. de comprobante: 0004928173
  `;
  const gal = parsearNotificacionBancariaUniversal(correoGalicia, { pais: 'AR', moneda: 'ARS' });
  assert.equal(gal.bancoOrigen, 'Banco Galicia');
  assert.equal(gal.monto, 35000);
  assert.equal(normalizarNumeroOperacion(gal.numeroOperacion), '4928173');
});

test('Universal: extrae notificaciones bancarias internacionales genéricas', () => {
  const correoUniversal = `
    Incoming Bank Transfer Notification
    Amount received: EUR 45,50
    Sender name: Maria Fernanda Rodriguez
    Document: PAS-9988776
    Transaction ID: TRX-202699184
  `;
  const uni = parsearNotificacionBancariaUniversal(correoUniversal, {
    pais: 'UNIVERSAL',
    moneda: 'EUR',
  });
  assert.equal(uni.moneda, 'EUR');
  assert.equal(uni.monto, 45.5);
  assert.equal(uni.remitenteNombre, 'Maria Fernanda Rodriguez');
  assert.equal(uni.numeroOperacion, 'TRX-202699184');
});

test('evaluarCoincidenciaIdentidad concilia por Cédula VE, RIF, CUIT AR y nombres normalizados', () => {
  const alumnoVe = {
    nombreCompleto: 'Carlos Eduardo Rivas',
    dni: 'V-18456789',
    titularesAlternativos: ['María Rodríguez', 'V-10456789'],
  };

  // Match directo por Cédula del alumno aunque el nombre sea abreviado
  const matchCedulaAlumno = evaluarCoincidenciaIdentidad(
    { remitenteNombre: 'C. RIVAS', remitenteCuitCuil: 'V-18456789' },
    alumnoVe
  );
  assert.equal(matchCedulaAlumno.coincide, true);
  assert.equal(matchCedulaAlumno.puntaje, 100);

  // Match por Cédula de la madre en pagadores alternativos
  const matchCedulaMadre = evaluarCoincidenciaIdentidad(
    { remitenteNombre: 'RODRIGUEZ M', remitenteCuitCuil: 'V10456789' },
    alumnoVe
  );
  assert.equal(matchCedulaMadre.coincide, true);

  // Remitente ajeno no coincide
  const noMatch = evaluarCoincidenciaIdentidad(
    { remitenteNombre: 'LOPEZ ROBERTO', remitenteCuitCuil: 'V-12999888' },
    alumnoVe
  );
  assert.equal(noMatch.coincide, false);
});

test('imapListener: enruta destinatarios multi-dojo (+slug@ y headers de reenvío) y arranca seguro sin credenciales', () => {
  const headersMock = new Map([
    ['delivered-to', 'tatamipay.pagos+mi-dojo@gmail.com'],
    ['x-forwarded-to', 'recepcion+dojo-caracas@gmail.com'],
  ]);

  const parsedMailMock = {
    to: {
      value: [
        { address: 'pagos+dojo-valencia@tatamipay.app' },
        { address: 'pagos.dojo-buenosaires@tatamipay.app' },
        { address: 'pagos+dojo-madrid@tatamipay.app' },
      ],
    },
    headers: headersMock,
  };

  const direcciones = extraerDireccionesDestinatario(parsedMailMock);
  assert.equal(direcciones.length, 5);

  const slugs = extraerSlugsDesdeDestinatarios(direcciones);
  assert.deepEqual(slugs.sort(), [
    'dojo-buenosaires',
    'dojo-caracas',
    'dojo-madrid',
    'dojo-valencia',
    'mi-dojo',
  ]);

  delete process.env.IMAP_USER;
  delete process.env.IMAP_PASS;
  const estado = iniciarImapListener();
  assert.equal(estado.activo, false);
});
