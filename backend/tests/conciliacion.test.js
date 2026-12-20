import assert from 'node:assert/strict';
import test from 'node:test';
import {
  coincidenNumerosReferencia,
  conciliarPagos,
  evaluarCoincidenciaIdentidad,
  normalizarDocumentoIdentidad,
  normalizarNumeroOperacion,
  parsearMontoUniversal,
  parsearNotificacionBancariaUniversal,
  verificarReportePagoAlumno,
} from '../src/services/conciliacion.service.js';
import { parsearCorreoBancario } from '../src/services/parsers/index.js';
import {
  extraerDireccionesDestinatario,
  extraerSlugsDesdeDestinatarios,
  iniciarImapListener,
} from '../src/services/imapListener.service.js';
import { marcarPagosNoEncontradosPorTimeout } from '../src/jobs/mensual.job.js';
import {
  decryptSecret,
  encryptSecret,
  validarConfiguracionCripto,
} from '../src/utils/crypto.js';
import { validarConfiguracionJwt } from '../src/middlewares/auth.middleware.js';
import { validarArchivoComprobante } from '../src/middlewares/upload.middleware.js';
import { calcularMontoBolivaresBcv, parseMontoSeguro } from '../src/utils/montos.js';

/**
 * Crea un cliente Prisma en memoria para probar la máquina de estados anti-fraude
 * y el cron de timeout de forma 100% determinista sin tocar la base de datos real.
 */
function crearDbEnMemoria({ dojos = [], alumnos = [], cuotas = [], movimientos = [], comprobantes = [] }) {
  const state = {
    dojos: [...dojos],
    alumnos: [...alumnos],
    cuotas: [...cuotas],
    movimientos: [...movimientos],
    comprobantes: [...comprobantes],
  };

  const matchFilter = (item, where = {}) => {
    for (const [k, v] of Object.entries(where)) {
      if (v === undefined) continue;
      if (k === 'NOT') {
        if (matchFilter(item, v)) return false;
        continue;
      }
      if (v && typeof v === 'object' && !(v instanceof Date)) {
        if ('in' in v && !v.in.includes(item[k])) return false;
        if ('notIn' in v && v.notIn.includes(item[k])) return false;
        if ('not' in v && item[k] === v.not) return false;
        if ('lte' in v && !(new Date(item[k]).getTime() <= new Date(v.lte).getTime())) return false;
      } else if (item[k] !== v) {
        return false;
      }
    }
    return true;
  };

  const api = {
    state,
    dojo: {
      findUnique: async ({ where }) => state.dojos.find((d) => d.id === where.id) || null,
    },
    movimientoBancario: {
      findMany: async ({ where } = {}) => state.movimientos.filter((m) => matchFilter(m, where)),
      update: async ({ where, data }) => {
        const idx = state.movimientos.findIndex((m) => m.id === where.id);
        state.movimientos[idx] = { ...state.movimientos[idx], ...data };
        return state.movimientos[idx];
      },
      updateMany: async ({ where, data }) => {
        let count = 0;
        state.movimientos = state.movimientos.map((m) => {
          if (matchFilter(m, where)) {
            count += 1;
            return { ...m, ...data };
          }
          return m;
        });
        return { count };
      },
    },
    cuota: {
      findMany: async ({ where, include } = {}) =>
        state.cuotas
          .filter((c) => matchFilter(c, where))
          .map((c) => ({
            ...c,
            ...(include?.alumno ? { alumno: state.alumnos.find((a) => a.id === c.alumnoId) } : {}),
            ...(include?.comprobantes
              ? { comprobantes: state.comprobantes.filter((cp) => cp.cuotaId === c.id) }
              : {}),
          })),
      update: async ({ where, data }) => {
        const idx = state.cuotas.findIndex((c) => c.id === where.id);
        state.cuotas[idx] = { ...state.cuotas[idx], ...data };
        return state.cuotas[idx];
      },
    },
    comprobanteAlumno: {
      findUnique: async ({ where, include } = {}) => {
        const comp = state.comprobantes.find((c) => c.id === where.id);
        if (!comp) return null;
        return {
          ...comp,
          ...(include?.cuota ? { cuota: state.cuotas.find((q) => q.id === comp.cuotaId) } : {}),
          ...(include?.alumno ? { alumno: state.alumnos.find((a) => a.id === comp.alumnoId) } : {}),
        };
      },
      findMany: async ({ where, include } = {}) =>
        state.comprobantes
          .filter((c) => matchFilter(c, where))
          .map((c) => ({
            ...c,
            ...(include?.cuota ? { cuota: state.cuotas.find((q) => q.id === c.cuotaId) } : {}),
            ...(include?.alumno ? { alumno: state.alumnos.find((a) => a.id === c.alumnoId) } : {}),
          })),
      update: async ({ where, data }) => {
        const idx = state.comprobantes.findIndex((c) => c.id === where.id);
        state.comprobantes[idx] = { ...state.comprobantes[idx], ...data };
        return state.comprobantes[idx];
      },
      updateMany: async ({ where, data }) => {
        let count = 0;
        state.comprobantes = state.comprobantes.map((c) => {
          if (matchFilter(c, where)) {
            count += 1;
            return { ...c, ...data };
          }
          return c;
        });
        return { count };
      },
    },
    $transaction: async (fn) => fn(api),
  };

  return api;
}

test('parsearMontoUniversal soporta Bs., USD, EUR y ARS', () => {
  assert.equal(parsearMontoUniversal('Bs. 1.500,00'), 1500);
  assert.equal(parsearMontoUniversal('VES 2.450,50'), 2450.5);
  assert.equal(parsearMontoUniversal('$ 30,00'), 30);
  assert.equal(parsearMontoUniversal('EUR 45,75'), 45.75);
  assert.equal(parsearMontoUniversal('$ 35.000,00'), 35000);
});

test('Parsers modulares: contrato estándar VE (Banesco, Mercantil, BDV, Bancamiga, Provincial)', () => {
  const correoBanesco = `
    Banesco Banco Universal - Aviso de Pago Móvil
    Recibiste un Pago Móvil de CARLOS EDUARDO RIVAS
    Monto acreditado: Bs. 1.500,00
    Cédula / RIF del ordenante: V-18456789
    Teléfono origen: 0414-1234567
    Nro. de referencia: 849201
  `;
  const r = parsearCorreoBancario(correoBanesco, { pais: 'VE', moneda: 'USD' });
  assert.equal(r.bancoOrigen, 'Banesco');
  assert.equal(r.moneda, 'VES');
  assert.equal(r.monto, 1500);
  assert.equal(r.referencia, '849201');
  assert.equal(r.titularOrigen, 'CARLOS EDUARDO RIVAS');
  assert.ok(r.fecha instanceof Date);
  assert.equal(r.documentoFiscal, 'V-18456789');
  assert.equal(r.telefonoOrigen, '0414-1234567');
  assert.equal(coincidenNumerosReferencia('000012849201', '849201'), true);

  const bancamiga = parsearCorreoBancario(
    `Bancamiga Banco Universal - Pago Móvil Recibido\nOrdenante: ANA PEREZ\nCédula: V-20111222\nMonto: Bs. 1.365,00\nReferencia: 554433`,
    { pais: 'VE' }
  );
  assert.equal(bancamiga.bancoOrigen, 'Bancamiga');
  assert.equal(bancamiga.moneda, 'VES');
  assert.equal(bancamiga.monto, 1365);
  assert.equal(bancamiga.referencia, '554433');

  const provincial = parsearCorreoBancario(
    `BBVA Provincial - Provinet Aviso\nRemitente: JOSE GOMEZ\nMonto: Bs. 2.100,00\nNúmero de referencia: 998877`,
    { pais: 'VE' }
  );
  assert.equal(provincial.bancoOrigen, 'BBVA Provincial');
  assert.equal(provincial.referencia, '998877');

  const mercantil = parsearNotificacionBancariaUniversal(
    `Banco Mercantil - Notificación Tpago\nCliente origen: RIVAS CARLOS EDUARDO\nIdentificación: V-18456789\nMonto: Bs. 2.055,00\nNúmero de referencia: 00492817`,
    { pais: 'VE' }
  );
  assert.equal(mercantil.bancoOrigen, 'Banco Mercantil');
  assert.equal(mercantil.monto, 2055);
  assert.equal(normalizarNumeroOperacion(mercantil.referencia), '492817');

  const bdv = parsearNotificacionBancariaUniversal(
    `Banco de Venezuela - PagoMóvilBDV Recibido\nOrdenante: CARLOS EDUARDO RIVAS\nCédula: V-18456789\nImporte: Bs. 2.055,00\nReferencia: 773920`,
    { pais: 'VE' }
  );
  assert.equal(bdv.bancoOrigen, 'Banco de Venezuela (BDV)');
  assert.equal(bdv.referencia, '773920');
});

test('Parsers modulares: contrato estándar AR (Mercado Pago y Galicia)', () => {
  const mp = parsearCorreoBancario(
    `Recibiste una transferencia de Lucas Ezequiel Sosa por $ 35.000,00 en tu cuenta de Mercado Pago.\nCUIT/CUIL: 20-36901245-1\nNúmero de operación: 89451203948`,
    { pais: 'AR', moneda: 'ARS' }
  );
  assert.equal(mp.bancoOrigen, 'Mercado Pago');
  assert.equal(mp.moneda, 'ARS');
  assert.equal(mp.monto, 35000);
  assert.equal(mp.referencia, '89451203948');
  assert.equal(mp.titularOrigen, 'Lucas Ezequiel Sosa');
  assert.ok(mp.fecha instanceof Date);
  assert.equal(mp.remitenteCuitCuil, '20-36901245-1');

  const gal = parsearCorreoBancario(
    `Banco Galicia - Aviso\nImporte acreditado: $ 35.000,00\nOrdenante: QUIROGA MARTA SUSANA\nCUIT del ordenante: 27-21458930-4\nNro. de comprobante: 0004928173`,
    { pais: 'AR' }
  );
  assert.equal(gal.bancoOrigen, 'Banco Galicia');
  assert.equal(gal.titularOrigen, 'QUIROGA MARTA SUSANA');
  assert.equal(normalizarNumeroOperacion(gal.referencia), '4928173');
});

test('Máquina de estados: pago verificado AR (cruce automático con Mercado Pago)', async () => {
  const ahora = new Date('2026-12-14T15:00:00Z');
  const db = crearDbEnMemoria({
    dojos: [{ id: 'dojo-ar', pais: 'AR', moneda: 'ARS' }],
    alumnos: [
      { id: 'al-1', dojoId: 'dojo-ar', nombreCompleto: 'Lucas Sosa', dni: '36901245', activo: true, titularesAlternativos: [] },
    ],
    cuotas: [
      {
        id: 'cuota-ar-1',
        dojoId: 'dojo-ar',
        alumnoId: 'al-1',
        mes: 12,
        anio: 2026,
        montoEsperado: 35000,
        estado: 'EN_REVISION',
        estadoVerificacion: 'EN_VERIFICACION',
        referenciaBancaria: '89451203948',
        createdAt: ahora,
      },
    ],
    comprobantes: [
      {
        id: 'comp-ar-1',
        dojoId: 'dojo-ar',
        alumnoId: 'al-1',
        cuotaId: 'cuota-ar-1',
        montoDetectado: 35000,
        numeroOperacionDetectado: '89451203948',
        referenciaBancaria: '89451203948',
        estadoValidacion: 'PENDIENTE_BANCO',
        estadoVerificacion: 'EN_VERIFICACION',
        createdAt: ahora,
      },
    ],
    movimientos: [
      {
        id: 'mov-ar-1',
        dojoId: 'dojo-ar',
        bancoOrigen: 'Mercado Pago',
        moneda: 'ARS',
        monto: 35000,
        remitenteNombre: 'Lucas Sosa',
        remitenteCuitCuil: '20-36901245-1',
        numeroOperacion: '89451203948',
        fechaAcreditacion: ahora,
        conciliado: false,
      },
    ],
  });

  const res = await verificarReportePagoAlumno('dojo-ar', 'comp-ar-1', { db, fechaReferencia: ahora });

  assert.equal(res.estadoVerificacion, 'VERIFICADO');
  assert.equal(res.conciliadoAutomaticamente, true);
  assert.equal(db.state.cuotas[0].estado, 'PAGADA');
  assert.equal(db.state.cuotas[0].estadoVerificacion, 'VERIFICADO');
  assert.ok(db.state.cuotas[0].verificadoEn instanceof Date);
  assert.equal(db.state.comprobantes[0].estadoVerificacion, 'VERIFICADO');
  assert.equal(db.state.movimientos[0].conciliado, true);
});

test('Máquina de estados: pago verificado VE (tasa BCV + recuperación desde ALERTA_NO_ENCONTRADO)', async () => {
  const ahora = new Date('2026-12-14T16:00:00Z');
  const db = crearDbEnMemoria({
    dojos: [{ id: 'dojo-ve', pais: 'VE', moneda: 'USD', tasaBcv: 50 }],
    alumnos: [
      { id: 'al-ve-1', dojoId: 'dojo-ve', nombreCompleto: 'Carlos Rivas', dni: 'V-18456789', activo: true, titularesAlternativos: [] },
    ],
    cuotas: [
      {
        id: 'cuota-ve-1',
        dojoId: 'dojo-ve',
        alumnoId: 'al-ve-1',
        mes: 12,
        anio: 2026,
        montoEsperado: 30, // 30 USD * 50 BCV = Bs. 1500
        estado: 'EN_REVISION',
        estadoVerificacion: 'ALERTA_NO_ENCONTRADO',
        referenciaBancaria: '849201',
        createdAt: new Date('2026-12-14T15:00:00Z'),
      },
    ],
    comprobantes: [
      {
        id: 'comp-ve-1',
        dojoId: 'dojo-ve',
        alumnoId: 'al-ve-1',
        cuotaId: 'cuota-ve-1',
        montoDetectado: 1500,
        numeroOperacionDetectado: '849201',
        referenciaBancaria: '849201',
        estadoValidacion: 'PENDIENTE_BANCO',
        estadoVerificacion: 'ALERTA_NO_ENCONTRADO',
        createdAt: new Date('2026-12-14T15:00:00Z'),
      },
    ],
    movimientos: [
      {
        id: 'mov-ve-1',
        dojoId: 'dojo-ve',
        bancoOrigen: 'Banesco',
        moneda: 'VES',
        monto: 1500,
        remitenteNombre: 'CARLOS RIVAS',
        remitenteCuitCuil: 'V-18456789 · 0414-1234567',
        numeroOperacion: '000012849201',
        fechaAcreditacion: ahora,
        conciliado: false,
      },
    ],
  });

  // Cuando llega tarde el correo bancario, conciliarPagos cruza también pagos en ALERTA_NO_ENCONTRADO
  const res = await conciliarPagos('dojo-ve', { db, fechaReferencia: ahora });

  assert.equal(res.totalConciliados, 1);
  assert.equal(db.state.cuotas[0].estado, 'PAGADA');
  assert.equal(db.state.cuotas[0].estadoVerificacion, 'VERIFICADO');
  assert.ok(db.state.cuotas[0].verificadoEn instanceof Date);
  assert.equal(db.state.comprobantes[0].estadoVerificacion, 'VERIFICADO');
});

test('Anti-fraude: referencia bancaria ya verificada se marca inmediatamente como ALERTA_DUPLICADO', async () => {
  const ahora = new Date('2026-12-14T17:00:00Z');
  const db = crearDbEnMemoria({
    dojos: [{ id: 'dojo-ve', pais: 'VE', moneda: 'USD', tasaBcv: 50 }],
    alumnos: [
      { id: 'al-1', dojoId: 'dojo-ve', nombreCompleto: 'Alumno A', dni: 'V-11111111', activo: true },
      { id: 'al-2', dojoId: 'dojo-ve', nombreCompleto: 'Alumno B', dni: 'V-22222222', activo: true },
    ],
    cuotas: [
      {
        id: 'cuota-1',
        dojoId: 'dojo-ve',
        alumnoId: 'al-1',
        mes: 12,
        anio: 2026,
        montoEsperado: 30,
        estado: 'PAGADA',
        estadoVerificacion: 'VERIFICADO',
        referenciaBancaria: '000012849201',
      },
      {
        id: 'cuota-2',
        dojoId: 'dojo-ve',
        alumnoId: 'al-2',
        mes: 12,
        anio: 2026,
        montoEsperado: 30,
        estado: 'EN_REVISION',
        estadoVerificacion: 'EN_VERIFICACION',
        referenciaBancaria: '849201',
      },
    ],
    comprobantes: [
      {
        id: 'comp-1',
        dojoId: 'dojo-ve',
        alumnoId: 'al-1',
        cuotaId: 'cuota-1',
        montoDetectado: 1500,
        numeroOperacionDetectado: '000012849201',
        referenciaBancaria: '000012849201',
        estadoValidacion: 'CONCILIADO_AUTO',
        estadoVerificacion: 'VERIFICADO',
      },
      {
        id: 'comp-fraude',
        dojoId: 'dojo-ve',
        alumnoId: 'al-2',
        cuotaId: 'cuota-2',
        montoDetectado: 1500,
        numeroOperacionDetectado: '849201',
        referenciaBancaria: '849201',
        estadoValidacion: 'PENDIENTE_BANCO',
        estadoVerificacion: 'EN_VERIFICACION',
      },
    ],
  });

  const res = await verificarReportePagoAlumno('dojo-ve', 'comp-fraude', { db, fechaReferencia: ahora });

  assert.equal(res.estadoVerificacion, 'ALERTA_DUPLICADO');
  assert.equal(res.duplicado, true);
  assert.equal(db.state.comprobantes[1].estadoVerificacion, 'ALERTA_DUPLICADO');
  assert.equal(db.state.cuotas[1].estadoVerificacion, 'ALERTA_DUPLICADO');
  assert.ok(db.state.cuotas[1].motivoRechazo.includes('849201'));
});

test('Cron timeout: pagos EN_VERIFICACION >30 min sin match pasan a ALERTA_NO_ENCONTRADO', async () => {
  const ahora = new Date('2026-12-14T18:00:00Z');
  const hace45Min = new Date(ahora.getTime() - 45 * 60 * 1000);
  const hace10Min = new Date(ahora.getTime() - 10 * 60 * 1000);

  const db = crearDbEnMemoria({
    cuotas: [
      { id: 'c-vieja', estado: 'EN_REVISION', estadoVerificacion: 'EN_VERIFICACION' },
      { id: 'c-reciente', estado: 'EN_REVISION', estadoVerificacion: 'EN_VERIFICACION' },
    ],
    comprobantes: [
      {
        id: 'comp-viejo',
        cuotaId: 'c-vieja',
        estadoVerificacion: 'EN_VERIFICACION',
        createdAt: hace45Min,
      },
      {
        id: 'comp-reciente',
        cuotaId: 'c-reciente',
        estadoVerificacion: 'EN_VERIFICACION',
        createdAt: hace10Min,
      },
    ],
  });

  const res = await marcarPagosNoEncontradosPorTimeout({ db, ahora, timeoutMinutos: 30 });

  assert.equal(res.pagosMarcadosAlerta, 1);
  assert.equal(db.state.comprobantes[0].estadoVerificacion, 'ALERTA_NO_ENCONTRADO');
  assert.equal(db.state.cuotas[0].estadoVerificacion, 'ALERTA_NO_ENCONTRADO');
  assert.equal(db.state.comprobantes[1].estadoVerificacion, 'EN_VERIFICACION');
  assert.equal(db.state.cuotas[1].estadoVerificacion, 'EN_VERIFICACION');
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

  // Normalización estricta de cédula/DNI sin prefijos ni puntos (V-31388348 === 31388348)
  assert.equal(normalizarDocumentoIdentidad('V-31.388.348'), '31388348');
  assert.equal(normalizarDocumentoIdentidad('E-31388348'), '31388348');
  assert.equal(
    evaluarCoincidenciaIdentidad(
      { remitenteNombre: 'SIN NOMBRE', remitenteCuitCuil: 'V-31388348' },
      { nombreCompleto: 'Pedro Perez', dni: '31388348', titularesAlternativos: [] }
    ).coincide,
    true
  );
});

test('VE: conciliación USD -> Bs. automática con tasa BCV sin tasa manual en dojo', async () => {
  const ahora = new Date('2026-12-17T14:00:00Z');
  const db = crearDbEnMemoria({
    dojos: [{ id: 'dojo-ve-auto', pais: 'VE', moneda: 'USD', tasaBcv: null }],
    alumnos: [
      { id: 'al-ve-auto', dojoId: 'dojo-ve-auto', nombreCompleto: 'Jose Pernalete', dni: '31388348', activo: true, titularesAlternativos: [] },
    ],
    cuotas: [
      {
        id: 'cuota-ve-auto',
        dojoId: 'dojo-ve-auto',
        alumnoId: 'al-ve-auto',
        mes: 12,
        anio: 2026,
        montoEsperado: 30, // 30 USD * 939.3233 BCV = Bs. 28179.70
        estado: 'EN_REVISION',
        estadoVerificacion: 'EN_VERIFICACION',
        referenciaBancaria: '998877',
        createdAt: ahora,
      },
    ],
    comprobantes: [
      {
        id: 'comp-ve-auto',
        dojoId: 'dojo-ve-auto',
        alumnoId: 'al-ve-auto',
        cuotaId: 'cuota-ve-auto',
        montoDetectado: 28179.7,
        numeroOperacionDetectado: '998877',
        referenciaBancaria: '998877',
        estadoValidacion: 'PENDIENTE_BANCO',
        estadoVerificacion: 'EN_VERIFICACION',
        createdAt: ahora,
      },
    ],
    movimientos: [
      {
        id: 'mov-ve-auto',
        dojoId: 'dojo-ve-auto',
        bancoOrigen: 'Banesco',
        moneda: 'VES',
        monto: 28179.7,
        remitenteNombre: 'JOSE PERNALETE',
        remitenteCuitCuil: 'V-31388348',
        numeroOperacion: '000012998877',
        fechaAcreditacion: ahora,
        conciliado: false,
      },
    ],
  });

  const res = await conciliarPagos('dojo-ve-auto', {
    db,
    fechaReferencia: ahora,
    tasasPais: [{ codigo: 'USD_BCV', valor: 939.3233, monedaDestino: 'VES' }],
  });

  assert.equal(res.totalConciliados, 1);
  assert.equal(db.state.cuotas[0].estado, 'PAGADA');
  assert.equal(db.state.cuotas[0].estadoVerificacion, 'VERIFICADO');
});

test('Anti-fraude: referencia coincide pero monto distinto cambia de inmediato a ALERTA_MONTO_DIFERENTE', async () => {
  const ahora = new Date('2026-12-17T15:00:00Z');
  const db = crearDbEnMemoria({
    dojos: [{ id: 'dojo-ar', pais: 'AR', moneda: 'ARS' }],
    alumnos: [
      { id: 'al-1', dojoId: 'dojo-ar', nombreCompleto: 'Lucas Sosa', dni: '36901245', activo: true, titularesAlternativos: [] },
    ],
    cuotas: [
      {
        id: 'cuota-1',
        dojoId: 'dojo-ar',
        alumnoId: 'al-1',
        mes: 12,
        anio: 2026,
        montoEsperado: 35000,
        estado: 'EN_REVISION',
        estadoVerificacion: 'EN_VERIFICACION',
        referenciaBancaria: '555444',
        createdAt: ahora,
      },
    ],
    comprobantes: [
      {
        id: 'comp-1',
        dojoId: 'dojo-ar',
        alumnoId: 'al-1',
        cuotaId: 'cuota-1',
        montoDetectado: 35000,
        numeroOperacionDetectado: '555444',
        referenciaBancaria: '555444',
        estadoValidacion: 'PENDIENTE_BANCO',
        estadoVerificacion: 'EN_VERIFICACION',
        createdAt: ahora,
      },
    ],
    movimientos: [
      {
        id: 'mov-1',
        dojoId: 'dojo-ar',
        bancoOrigen: 'Mercado Pago',
        moneda: 'ARS',
        monto: 20000, // Pagó menos de los 35.000 esperados
        remitenteNombre: 'Lucas Sosa',
        remitenteCuitCuil: '20-36901245-1',
        numeroOperacion: '555444',
        fechaAcreditacion: ahora,
        conciliado: false,
      },
    ],
  });

  const res = await verificarReportePagoAlumno('dojo-ar', 'comp-1', { db, fechaReferencia: ahora });

  assert.equal(res.estadoVerificacion, 'ALERTA_MONTO_DIFERENTE');
  assert.equal(db.state.comprobantes[0].estadoVerificacion, 'ALERTA_MONTO_DIFERENTE');
  assert.equal(db.state.cuotas[0].estadoVerificacion, 'ALERTA_MONTO_DIFERENTE');
  assert.equal(db.state.cuotas[0].estado, 'EN_REVISION');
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

test('parseMontoSeguro y conversión BCV: 30 USD x 939.92 = 28197.60 (nunca 28.20)', () => {
  assert.equal(parseMontoSeguro('28.197,60'), 28197.6);
  assert.equal(parseMontoSeguro('Bs. 28.197,60'), 28197.6);
  assert.equal(parseMontoSeguro('28.197'), 28197);
  assert.equal(parseMontoSeguro('939,92', { decimales: 4 }), 939.92);
  assert.equal(parseMontoSeguro('939.9233', { decimales: 4 }), 939.9233);
  assert.equal(parseMontoSeguro('30'), 30);

  const montoBs = calcularMontoBolivaresBcv(30, 939.92);
  assert.equal(montoBs, 28197.6);
  assert.notEqual(montoBs, 28.2);
});

test('Parsers VE: Binance Pay (30.00 USDT + Order ID), BDV sin prefijo V y Zelle con memo/email', () => {
  // 1. Binance Pay
  const binance = parsearCorreoBancario(
    `Binance Pay - Payment Received\nYou have received 30.00 USDT from Carlos Rivas\nOrder ID: 289471928374`,
    { pais: 'VE', moneda: 'USD' }
  );
  assert.equal(binance.bancoOrigen, 'Binance Pay');
  assert.equal(binance.moneda, 'USD');
  assert.equal(binance.monto, 30);
  assert.equal(binance.referencia, '289471928374');
  assert.equal(binance.numeroOperacionAutogenerado, false);

  // 2. BDV Pago Móvil con cédula solo números (sin prefijo V-)
  const bdvSinV = parsearCorreoBancario(
    `Banco de Venezuela - PagoMóvilBDV\nOrdenante: PEDRO PEREZ\nCedula: 18456789\nMonto: Bs. 28.197,60\nReferencia: 665544`,
    { pais: 'VE' }
  );
  assert.equal(bdvSinV.bancoOrigen, 'Banco de Venezuela (BDV)');
  assert.equal(bdvSinV.documentoFiscal, '18456789');
  assert.equal(bdvSinV.monto, 28197.6);
  assert.equal(bdvSinV.referencia, '665544');

  // 3. Zelle con memo y correo del remitente
  const zelle = parsearCorreoBancario(
    `Zelle Payment Received\nMaria Lopez sent you $30.00\nSender email: maria.lopez@gmail.com\nMemo: Cuota diciembre BJJ\nConfirmation Number: ZEL88442211`,
    { pais: 'VE', moneda: 'USD' }
  );
  assert.equal(zelle.bancoOrigen, 'Zelle');
  assert.equal(zelle.moneda, 'USD');
  assert.equal(zelle.monto, 30);
  assert.equal(zelle.referencia, 'ZEL88442211');
  assert.equal(zelle.memo, 'Cuota diciembre BJJ');
  assert.equal(zelle.remitenteEmailDetectado, 'maria.lopez@gmail.com');
});

test('Parsers AR: Mercado Pago extrae titularOrigen "Juan Perez" antes de "te transfirió"', () => {
  const mpFrase = parsearCorreoBancario(
    `Mercado Pago\nJuan Perez te transfirió dinero a tu cuenta de Mercado Pago\nMonto: $ 35.000,00\nNúmero de operación: 9911223344`,
    { pais: 'AR', moneda: 'ARS' }
  );
  assert.equal(mpFrase.bancoOrigen, 'Mercado Pago');
  assert.equal(mpFrase.moneda, 'ARS');
  assert.equal(mpFrase.monto, 35000);
  assert.equal(mpFrase.titularOrigen, 'Juan Perez');
  assert.equal(mpFrase.referencia, '9911223344');
});

test('Seguridad: ENCRYPTION_KEY obligatoria en producción y allowlist MIME en uploads', () => {
  const envAnterior = process.env.NODE_ENV;
  const keyAnterior = process.env.ENCRYPTION_KEY;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.ENCRYPTION_KEY;
    assert.throws(() => validarConfiguracionCripto(), /ENCRYPTION_KEY/);

    process.env.ENCRYPTION_KEY = 'clave_super_segura_prod';
    assert.doesNotThrow(() => validarConfiguracionCripto());
  } finally {
    process.env.NODE_ENV = envAnterior;
    if (keyAnterior === undefined) delete process.env.ENCRYPTION_KEY;
    else process.env.ENCRYPTION_KEY = keyAnterior;
  }

  let errOk = null;
  let aceptado = false;
  validarArchivoComprobante(null, { mimetype: 'image/png', originalname: 'pago.png' }, (e, ok) => {
    errOk = e;
    aceptado = ok;
  });
  assert.equal(errOk, null);
  assert.equal(aceptado, true);

  let errMal = null;
  validarArchivoComprobante(null, { mimetype: 'text/html', originalname: 'fake.png' }, (e) => {
    errMal = e;
  });
  assert.ok(errMal instanceof Error);
  assert.equal(errMal.status, 400);

  // JWT_SECRET obligatorio en producción
  const jwtAnterior = process.env.JWT_SECRET;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.JWT_SECRET;
    assert.throws(() => validarConfiguracionJwt(), /JWT_SECRET/);

    process.env.JWT_SECRET = 'jwt_prod_seguro';
    assert.doesNotThrow(() => validarConfiguracionJwt());
  } finally {
    process.env.NODE_ENV = envAnterior;
    if (jwtAnterior === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = jwtAnterior;
  }
});

test('Concurrencia: lock por dojoId + updateMany condicional evitan doble conciliación simultánea', async () => {
  const ahora = new Date('2026-12-18T12:00:00Z');
  const db = crearDbEnMemoria({
    dojos: [{ id: 'dojo-lock', pais: 'AR', moneda: 'ARS' }],
    alumnos: [
      { id: 'al-1', dojoId: 'dojo-lock', nombreCompleto: 'Lucas Sosa', dni: '36901245', activo: true, titularesAlternativos: [] },
    ],
    cuotas: [
      {
        id: 'cuota-lock-1',
        dojoId: 'dojo-lock',
        alumnoId: 'al-1',
        mes: 12,
        anio: 2026,
        montoEsperado: 35000,
        estado: 'EN_REVISION',
        estadoVerificacion: 'EN_VERIFICACION',
        referenciaBancaria: '777888',
        createdAt: ahora,
      },
    ],
    comprobantes: [
      {
        id: 'comp-lock-1',
        dojoId: 'dojo-lock',
        alumnoId: 'al-1',
        cuotaId: 'cuota-lock-1',
        montoDetectado: 35000,
        numeroOperacionDetectado: '777888',
        referenciaBancaria: '777888',
        estadoValidacion: 'PENDIENTE_BANCO',
        estadoVerificacion: 'EN_VERIFICACION',
        createdAt: ahora,
      },
    ],
    movimientos: [
      {
        id: 'mov-lock-1',
        dojoId: 'dojo-lock',
        bancoOrigen: 'Mercado Pago',
        moneda: 'ARS',
        monto: 35000,
        remitenteNombre: 'Lucas Sosa',
        remitenteCuitCuil: '20-36901245-1',
        numeroOperacion: '777888',
        fechaAcreditacion: ahora,
        conciliado: false,
      },
    ],
  });

  // Lanzar dos conciliaciones concurrentes sobre el mismo dojoId
  const [r1, r2] = await Promise.all([
    conciliarPagos('dojo-lock', { db, fechaReferencia: ahora }),
    conciliarPagos('dojo-lock', { db, fechaReferencia: ahora }),
  ]);

  assert.equal(r1.totalConciliados + r2.totalConciliados, 1);
  assert.equal(db.state.movimientos[0].conciliado, true);
  assert.equal(db.state.cuotas[0].estado, 'PAGADA');
});

test('Storage R2: fallback local en dev/test y bloqueo en producción sin credenciales R2', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { subirComprobante, obtenerUrlComprobante } = await import(
    '../src/services/storage.service.js'
  );

  const prevEnv = {
    NODE_ENV: process.env.NODE_ENV,
    R2_ENDPOINT: process.env.R2_ENDPOINT,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
  };

  try {
    delete process.env.R2_ENDPOINT;
    delete process.env.R2_ACCESS_KEY_ID;
    delete process.env.R2_SECRET_ACCESS_KEY;
    delete process.env.R2_BUCKET_NAME;
    process.env.NODE_ENV = 'test';

    // 1. En test/dev sin R2 guarda en disco local y devuelve ruta /uploads/comprobantes/...
    const rutaLocal = await subirComprobante({
      buffer: Buffer.from('comprobante-test-pdf'),
      mimetype: 'application/pdf',
      originalname: 'recibo.pdf',
      slugDojo: 'dojo-test',
    });
    assert.match(rutaLocal, /^\/uploads\/comprobantes\/dojo-test-comprobante-\d+-[a-f0-9]+\.pdf$/);

    // 2. obtenerUrlComprobante devuelve rutas locales tal cual
    assert.equal(await obtenerUrlComprobante(rutaLocal), rutaLocal);

    // Limpiar archivo temporal generado en test
    const absPath = path.resolve(process.cwd(), rutaLocal.replace(/^\//, ''));
    if (fs.existsSync(absPath)) fs.unlinkSync(absPath);

    // 3. En producción sin variables R2 debe lanzar error claro
    process.env.NODE_ENV = 'production';
    await assert.rejects(
      () =>
        subirComprobante({
          buffer: Buffer.from('comprobante-prod'),
          mimetype: 'image/png',
          originalname: 'pago.png',
          slugDojo: 'dojo-prod',
        }),
      /Cloudflare R2 no configurado en producción/i
    );
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('SMS Pago Móvil VE: BDV, Banesco y Mercantil extraen monto/referencia y concilian automáticamente', async () => {
  const smsBdv =
    'BDV: Ha recibido un PagoMovilBDV de 04141234567 por Bs. 1.250,00 Ref: 00849201';
  const smsBanesco =
    'Banesco le informa: Recibio Pago Movil de 04241112233 por Bs 1250.00 Nro 992418';
  const smsMercantil =
    'Mercantil Tpago: Recibiste VES 1.250,00 del 04161234567. Operacion 00441820';

  const pBdv = parsearCorreoBancario(smsBdv, { pais: 'VE', moneda: 'VES', remitenteEmail: '2661' });
  assert.equal(pBdv.bancoOrigen, 'Banco de Venezuela (BDV)');
  assert.equal(pBdv.moneda, 'VES');
  assert.equal(pBdv.monto, 1250);
  assert.equal(pBdv.referencia, '00849201');
  assert.equal(pBdv.telefonoOrigen, '0414-1234567');

  const pBanesco = parsearCorreoBancario(smsBanesco, { pais: 'VE', moneda: 'VES' });
  assert.equal(pBanesco.bancoOrigen, 'Banesco');
  assert.equal(pBanesco.moneda, 'VES');
  assert.equal(pBanesco.monto, 1250);
  assert.equal(pBanesco.referencia, '992418');
  assert.equal(pBanesco.telefonoOrigen, '0424-1112233');

  const pMercantil = parsearCorreoBancario(smsMercantil, { pais: 'VE', moneda: 'VES' });
  assert.equal(pMercantil.bancoOrigen, 'Banco Mercantil');
  assert.equal(pMercantil.moneda, 'VES');
  assert.equal(pMercantil.monto, 1250);
  assert.equal(pMercantil.referencia, '00441820');
  assert.equal(pMercantil.telefonoOrigen, '0416-1234567');

  // Conciliación automática completa desde SMS BDV contra reporte de alumno (últimos 6 dígitos)
  const ahora = new Date('2026-12-20T16:00:00Z');
  const db = crearDbEnMemoria({
    dojos: [{ id: 'dojo-sms', pais: 'VE', moneda: 'VES' }],
    alumnos: [
      {
        id: 'al-sms-1',
        dojoId: 'dojo-sms',
        nombreCompleto: 'Valentina Rojas',
        dni: 'V-27114502',
        telefono: '+58 414-1234567',
        activo: true,
        titularesAlternativos: [],
      },
    ],
    cuotas: [
      {
        id: 'cuota-sms-1',
        dojoId: 'dojo-sms',
        alumnoId: 'al-sms-1',
        mes: 12,
        anio: 2026,
        montoEsperado: 1250,
        estado: 'EN_REVISION',
        estadoVerificacion: 'EN_VERIFICACION',
        referenciaBancaria: '849201',
        createdAt: ahora,
      },
    ],
    comprobantes: [
      {
        id: 'comp-sms-1',
        dojoId: 'dojo-sms',
        alumnoId: 'al-sms-1',
        cuotaId: 'cuota-sms-1',
        montoDetectado: 1250,
        numeroOperacionDetectado: '849201',
        referenciaBancaria: '849201',
        estadoValidacion: 'PENDIENTE_BANCO',
        estadoVerificacion: 'EN_VERIFICACION',
        createdAt: ahora,
      },
    ],
    movimientos: [
      {
        id: 'mov-sms-1',
        dojoId: 'dojo-sms',
        bancoOrigen: pBdv.bancoOrigen,
        moneda: pBdv.moneda,
        monto: pBdv.monto,
        remitenteNombre: pBdv.remitenteNombre,
        remitenteCuitCuil: pBdv.remitenteCuitCuil,
        numeroOperacion: pBdv.referencia,
        fechaAcreditacion: ahora,
        conciliado: false,
      },
    ],
  });

  const res = await conciliarPagos('dojo-sms', { db, fechaReferencia: ahora });
  assert.equal(res.totalConciliados, 1);
  assert.equal(db.state.cuotas[0].estado, 'PAGADA');
  assert.equal(db.state.cuotas[0].estadoVerificacion, 'VERIFICADO');
  assert.equal(db.state.movimientos[0].conciliado, true);
});
