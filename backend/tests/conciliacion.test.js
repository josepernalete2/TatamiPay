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
import { decryptSecret, encryptSecret } from '../src/utils/crypto.js';

test('parsearMontoUniversal soporta Bs., USD, EUR y ARS', () => {
  assert.equal(parsearMontoUniversal('Bs. 1.500,00'), 1500);
  assert.equal(parsearMontoUniversal('VES 2.450,50'), 2450.5);
  assert.equal(parsearMontoUniversal('$ 30,00'), 30);
  assert.equal(parsearMontoUniversal('EUR 45,75'), 45.75);
  assert.equal(parsearMontoUniversal('$ 35.000,00'), 35000);
});

test('VE: Pago Móvil Banesco extrae monto Bs., cédula, teléfono origen y referencia', () => {
  const correo = `
    Banesco Banco Universal - Aviso de Pago Móvil
    Recibiste un Pago Móvil de CARLOS EDUARDO RIVAS
    Monto acreditado: Bs. 1.500,00
    Cédula / RIF del ordenante: V-18456789
    Teléfono origen: 0414-1234567
    Nro. de referencia: 849201
  `;
  const r = parsearNotificacionBancariaUniversal(correo, { pais: 'VE', moneda: 'USD' });
  assert.equal(r.bancoOrigen, 'Banesco');
  assert.equal(r.moneda, 'VES');
  assert.equal(r.monto, 1500);
  assert.equal(r.remitenteNombre, 'CARLOS EDUARDO RIVAS');
  assert.equal(r.documentoFiscal, 'V-18456789');
  assert.equal(r.telefonoOrigen, '0414-1234567');
  assert.equal(r.numeroOperacion, '849201');
  assert.equal(coincidenNumerosReferencia('000012849201', '849201'), true);
});

test('VE: Mercantil y BDV se detectan con prioridad venezolana', () => {
  const mercantil = parsearNotificacionBancariaUniversal(
    `Banco Mercantil - Notificación Tpago\nCliente origen: RIVAS CARLOS EDUARDO\nIdentificación: V-18456789\nMonto: Bs. 2.055,00\nNúmero de referencia: 00492817`,
    { pais: 'VE' }
  );
  assert.equal(mercantil.bancoOrigen, 'Banco Mercantil');
  assert.equal(mercantil.monto, 2055);
  assert.equal(normalizarNumeroOperacion(mercantil.numeroOperacion), '492817');

  const bdv = parsearNotificacionBancariaUniversal(
    `Banco de Venezuela - PagoMóvilBDV Recibido\nOrdenante: CARLOS EDUARDO RIVAS\nCédula: V-18456789\nImporte: Bs. 2.055,00\nReferencia: 773920`,
    { pais: 'VE' }
  );
  assert.equal(bdv.bancoOrigen, 'Banco de Venezuela (BDV)');
  assert.equal(bdv.numeroOperacion, '773920');
});

test('AR: Mercado Pago y Galicia extraen ARS, CUIT y operación', () => {
  const mp = parsearNotificacionBancariaUniversal(
    `Recibiste una transferencia de Lucas Ezequiel Sosa por $ 35.000,00 en tu cuenta de Mercado Pago.\nCUIT/CUIL: 20-36901245-1\nNúmero de operación: 89451203948`,
    { pais: 'AR', moneda: 'ARS' }
  );
  assert.equal(mp.bancoOrigen, 'Mercado Pago');
  assert.equal(mp.moneda, 'ARS');
  assert.equal(mp.monto, 35000);
  assert.equal(mp.remitenteNombre, 'Lucas Ezequiel Sosa');
  assert.equal(mp.remitenteCuitCuil, '20-36901245-1');
  assert.equal(mp.numeroOperacion, '89451203948');

  const gal = parsearNotificacionBancariaUniversal(
    `Banco Galicia - Aviso\nImporte acreditado: $ 35.000,00\nOrdenante: QUIROGA MARTA SUSANA\nCUIT del ordenante: 27-21458930-4\nNro. de comprobante: 0004928173`,
    { pais: 'AR' }
  );
  assert.equal(gal.bancoOrigen, 'Banco Galicia');
  assert.equal(gal.remitenteNombre, 'QUIROGA MARTA SUSANA');
  assert.equal(normalizarNumeroOperacion(gal.numeroOperacion), '4928173');
});

test('Identidad: cédula VE, teléfono Pago Móvil, CUIT AR y pagador alternativo', () => {
  const alumnoVe = {
    nombreCompleto: 'Carlos Eduardo Rivas',
    dni: 'V-18456789',
    telefono: '+58 414 123-4567',
    titularesAlternativos: ['María Rodríguez', 'V-10456789'],
  };
  assert.equal(
    evaluarCoincidenciaIdentidad({ remitenteNombre: 'X', remitenteCuitCuil: 'V-18456789' }, alumnoVe).coincide,
    true
  );
  assert.equal(
    evaluarCoincidenciaIdentidad(
      { remitenteNombre: 'Pago Móvil', remitenteCuitCuil: '0414-1234567' },
      alumnoVe
    ).coincide,
    true
  );
  assert.equal(
    evaluarCoincidenciaIdentidad({ remitenteNombre: 'RODRIGUEZ M', remitenteCuitCuil: 'V10456789' }, alumnoVe).coincide,
    true
  );
  assert.equal(
    evaluarCoincidenciaIdentidad({ remitenteNombre: 'LOPEZ ROBERTO', remitenteCuitCuil: 'V-12999888' }, alumnoVe).coincide,
    false
  );

  const alumnoAr = { nombreCompleto: 'Lucas Sosa', dni: '36901245', titularesAlternativos: [] };
  assert.equal(
    evaluarCoincidenciaIdentidad({ remitenteNombre: 'Z', remitenteCuitCuil: '20-36901245-1' }, alumnoAr).coincide,
    true
  );
});

test('imapListener: enruta +slug@ y arranca seguro sin credenciales', () => {
  const parsed = {
    to: { value: [{ address: 'tatamipay.pagos+dojo-caracas@gmail.com' }] },
    headers: new Map([['delivered-to', 'pagos+dojo-palermo@tatamipay.app']]),
  };
  const dirs = extraerDireccionesDestinatario(parsed);
  assert.deepEqual(extraerSlugsDesdeDestinatarios(dirs).sort(), ['dojo-caracas', 'dojo-palermo']);

  delete process.env.IMAP_USER;
  delete process.env.IMAP_PASS;
  const estado = iniciarImapListener();
  assert.equal(estado.activo, false);
  assert.equal(estado.modoPorDojo, true);
});

test('crypto: cifra y descifra contraseñas IMAP con AES-256-GCM', () => {
  const secreto = 'abcd efgh ijkl mnop';
  const cifrado = encryptSecret(secreto);
  assert.notEqual(cifrado, secreto);
  assert.equal(cifrado.split(':').length, 3);
  assert.equal(decryptSecret(cifrado), secreto);
});
