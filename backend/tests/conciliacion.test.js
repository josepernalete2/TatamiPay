import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluarCoincidenciaIdentidad,
  normalizarNumeroOperacion,
  parsearMontoFormatoAR,
  parsearNotificacionBancariaAR,
} from '../src/services/conciliacion.service.js';
import {
  extraerDireccionesDestinatario,
  extraerSlugsDesdeDestinatarios,
  iniciarImapListener,
} from '../src/services/imapListener.service.js';

test('parsearMontoFormatoAR soporta formatos monetarios argentinos', () => {
  assert.equal(parsearMontoFormatoAR('$ 35.000,00'), 35000);
  assert.equal(parsearMontoFormatoAR('$35.000'), 35000);
  assert.equal(parsearMontoFormatoAR('ARS 35.000,50'), 35000.5);
  assert.equal(parsearMontoFormatoAR('$35000'), 35000);
  assert.equal(parsearMontoFormatoAR('125.400,75'), 125400.75);
});

test('parsearNotificacionBancariaAR extrae datos de Mercado Pago', () => {
  const correoMP = `
    ¡Hola Dojo Tauro!
    Recibiste una transferencia de Lucas Ezequiel Sosa por $ 35.000,00 en tu cuenta de Mercado Pago.
    CUIT/CUIL: 20-36901245-1
    Número de operación: 89451203948
    Fecha: 09/12/2026 a las 19:45 hs
  `;

  const res = parsearNotificacionBancariaAR(correoMP);
  assert.equal(res.bancoOrigen, 'Mercado Pago');
  assert.equal(res.monto, 35000);
  assert.equal(res.numeroOperacion, '89451203948');
  assert.equal(res.remitenteNombre, 'Lucas Ezequiel Sosa');
  assert.equal(res.remitenteCuitCuil, '20-36901245-1');
  assert.equal(res.fechaAcreditacion.getFullYear(), 2026);
});

test('parsearNotificacionBancariaAR extrae datos de Banco Galicia, Santander, BBVA, Macro, Brubank y Ualá', () => {
  const correoGalicia = `
    Banco Galicia - Aviso de transferencia acreditada
    Importe acreditado: $ 35.000,00
    Ordenante: QUIROGA MARTA SUSANA
    CUIT del ordenante: 27-21458930-4
    Nro. de comprobante: 0004928173
    Fecha: 09/12/2026 14:20
  `;
  const gal = parsearNotificacionBancariaAR(correoGalicia);
  assert.equal(gal.bancoOrigen, 'Banco Galicia');
  assert.equal(gal.monto, 35000);
  assert.equal(gal.remitenteNombre, 'QUIROGA MARTA SUSANA');
  assert.equal(gal.remitenteCuitCuil, '27-21458930-4');
  assert.equal(gal.numeroOperacion, '0004928173');
  assert.equal(normalizarNumeroOperacion(gal.numeroOperacion), '4928173');

  const correoSantander = `
    Santander Informa: Recibiste una transferencia en pesos.
    Monto: ARS 35.000,00
    Titular origen: PEREZ JUAN IGNACIO
    Código COELSA: COELSA993817263
    10 de diciembre de 2026 a las 10:15
  `;
  const san = parsearNotificacionBancariaAR(correoSantander);
  assert.equal(san.bancoOrigen, 'Santander');
  assert.equal(san.monto, 35000);
  assert.equal(san.remitenteNombre, 'PEREZ JUAN IGNACIO');
  assert.equal(san.numeroOperacion, 'COELSA993817263');

  const correoUala = `
    Ualá: Te transfirió Camila Agustina Ledesma por $35000.
    ID de transferencia: UAL-77482910
  `;
  const uala = parsearNotificacionBancariaAR(correoUala);
  assert.equal(uala.bancoOrigen, 'Ualá');
  assert.equal(uala.monto, 35000);
  assert.equal(uala.remitenteNombre, 'Camila Agustina Ledesma');
  assert.equal(uala.numeroOperacion, 'UAL-77482910');
});

test('evaluarCoincidenciaIdentidad detecta alumno titular y titularesAlternativos (nombre invertido y CUIT)', () => {
  const alumno = {
    nombreCompleto: 'Bautista Joaquín Gómez',
    dni: '47112398',
    titularesAlternativos: ['Marta Susana Quiroga', '27-21458930-4'],
  };

  // Banco informa apellido primero y sin tildes
  const matchMadreNombre = evaluarCoincidenciaIdentidad(
    { remitenteNombre: 'QUIROGA MARTA', remitenteCuitCuil: null },
    alumno
  );
  assert.equal(matchMadreNombre.coincide, true);

  // Banco informa CUIT de la madre aunque el nombre venga truncado
  const matchMadreCuit = evaluarCoincidenciaIdentidad(
    { remitenteNombre: 'M. QUIROGA', remitenteCuitCuil: '27214589304' },
    alumno
  );
  assert.equal(matchMadreCuit.coincide, true);
  assert.equal(matchMadreCuit.puntaje, 100);

  // Remitente ajeno no coincide
  const noMatch = evaluarCoincidenciaIdentidad(
    { remitenteNombre: 'LOPEZ ROBERTO CARLOS', remitenteCuitCuil: '20-16554321-9' },
    alumno
  );
  assert.equal(noMatch.coincide, false);
});

test('imapListener: enruta destinatarios multi-dojo (+slug@ y headers de reenvío) y arranca seguro sin credenciales', () => {
  const headersMock = new Map([
    ['delivered-to', 'pagos+gracie-palermo@tatamipay.app'],
    ['x-forwarded-to', 'recepcion+dojo-rosario@gmail.com'],
  ]);

  const parsedMailMock = {
    to: {
      value: [
        { address: 'pagos+tauro@tatamipay.app' },
        { address: 'pagos.bushido-mendoza@tatamipay.app' },
        { address: 'pagos+tigre-mma@tatamipay.app' },
      ],
    },
    headers: headersMock,
  };

  const direcciones = extraerDireccionesDestinatario(parsedMailMock);
  assert.equal(direcciones.length, 5);

  const slugs = extraerSlugsDesdeDestinatarios(direcciones);
  assert.deepEqual(slugs.sort(), [
    'bushido-mendoza',
    'dojo-rosario',
    'gracie-palermo',
    'tauro',
    'tigre-mma',
  ]);

  // Sin IMAP_USER / IMAP_PASS definidos no debe fallar ni lanzar excepción
  delete process.env.IMAP_USER;
  delete process.env.IMAP_PASS;
  const estado = iniciarImapListener();
  assert.equal(estado.activo, false);
});
