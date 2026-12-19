export const BANCOS_VENEZUELA = [
  '0102 - Banco de Venezuela (BDV)',
  '0134 - Banesco',
  '0105 - Banco Mercantil',
  '0108 - BBVA Provincial',
  '0172 - Bancamiga',
  '0191 - Banco Nacional de Crédito (BNC)',
  '0174 - Banplus',
  '0115 - Banco Exterior',
  '0175 - Banco Bicentenario',
  '0163 - Banco del Tesoro',
  '0151 - BFC (Banco Fondo Común)',
  '0128 - Banco Caroní',
  '0171 - Banco Activo',
  '0114 - Bancaribe',
  '0156 - 100% Banco',
  '0138 - Banco Plaza',
  '0137 - Sofitasa',
  '0169 - Mi Banco',
  '0157 - DelSur',
  '0168 - Bancrecer',
];

export const BANCOS_ARGENTINA = [
  'Mercado Pago',
  'Banco Galicia',
  'Banco Santander',
  'BBVA Argentina',
  'Banco Macro',
  'Banco Nación (BNA)',
  'Banco Provincia',
  'Banco Ciudad',
  'Brubank',
  'Ualá',
  'Naranja X',
  'Personal Pay',
  'Banco ICBC',
  'Banco HSBC',
  'Banco Patagonia',
  'Banco Supervielle',
  'Banco Credicoop',
];

export const METODOS_PAGO_VENEZUELA = [
  'Pago Móvil Interbancario',
  'Transferencia Bancaria Nacional (20 dígitos)',
  'Efectivo USD / EUR en tatami',
  'Zelle / Transferencia Internacional',
];

export const METODOS_PAGO_ARGENTINA = [
  'Transferencia Bancaria / Billetera Virtual (Alias / CBU / CVU)',
  'Efectivo ARS en tatami',
];

export const REGIONAL_CONFIG = {
  VE: {
    codigo: 'VE',
    nombre: 'Venezuela',
    bandera: '🇻🇪',
    monedaDefault: 'USD',
    monedas: [
      { codigo: 'USD', etiqueta: 'USD — Dólares BCV ($)', simbolo: '$' },
      { codigo: 'VES', etiqueta: 'VES — Bolívares (Bs.)', simbolo: 'Bs.' },
      { codigo: 'EUR', etiqueta: 'EUR — Euros BCV (€)', simbolo: '€' },
    ],
    bancos: BANCOS_VENEZUELA,
    metodosPago: METODOS_PAGO_VENEZUELA,
    identificadorFiscalLabel: 'Cédula / RIF',
    documentoCorto: 'Cédula',
    datosTransferenciaLabel: 'Pago Móvil / Cuenta Bancaria',
    prefijoTelefono: '+58',
    placeholderTelefono: '+58 414 123-4567',
    placeholderPagoMovilTelefono: '0414-1234567',
    placeholderPagoMovilCedula: 'V-12345678 o J-40123456-7',
    placeholderDocumento: 'Ej: V-18456789, E-81234567 o J-40123456-7',
    placeholderCuentaPrincipal: '0134-0000-00-0000000000 (20 dígitos) o correo Zelle',
    placeholderPagadorAlt: 'Ej: María Rodríguez, V-10456789 o 0414-1234567 (Enter)',
    metodoEfectivoTatami: 'Efectivo USD / EUR en tatami',
    textos: {
      contanosDojo: 'Cuéntanos sobre tu Dojo',
      ayudaWhatsappDojo:
        'Tus alumnos verán un botón para escribirte directo si tienen dudas, y tú podrás enviarles recordatorios en 1 clic.',
      dondeRecibesPagos: '¿Dónde recibes los pagos?',
      pasoDondeCobras: 'Dónde cobras',
      conectaGmail: 'Conecta tu Gmail en 1 clic',
      conectaCorreoDesc:
        'Conecta el correo donde te avisa tu banco para confirmar las cuotas de tus alumnos sin revisar comprobantes uno por uno.',
      desconectarCuandoQuieras: 'Acceso de solo lectura · Puedes desconectarlo cuando quieras',
      opcionAlternativaCorreo:
        '¿Usas Outlook, Hotmail o correo corporativo? Ver opción alternativa',
      pasoReenvio1: 'Abre tu correo y entra a',
      pasoReenvio2:
        'Crea una regla para reenviar los avisos de tu banco hacia el correo que copiaste arriba.',
      pasoReenvio3: 'Guarda la regla y los pagos entrarán automáticamente a tu panel.',
      siguePasosConfig:
        'Sigue estos 4 pasos simples para dejar tu academia cobrando y verificando pagos sola.',
      ingresaDocumento: 'Ingresa tu Cédula para ver tu cuota',
      seleccionaBanco: 'Selecciona tu banco...',
      tocaCambiarImagen: 'Toca para cambiar imagen',
      estasAlDiaDesc: 'No tienes cuotas pendientes en este momento. ¡Nos vemos en el tatami!',
      aTasaBcv: 'a tasa BCV',
    },
  },
  AR: {
    codigo: 'AR',
    nombre: 'Argentina',
    bandera: '🇦🇷',
    monedaDefault: 'ARS',
    monedas: [{ codigo: 'ARS', etiqueta: 'ARS — Pesos Argentinos ($)', simbolo: '$' }],
    bancos: BANCOS_ARGENTINA,
    metodosPago: METODOS_PAGO_ARGENTINA,
    identificadorFiscalLabel: 'DNI / CUIT / CUIL',
    documentoCorto: 'DNI',
    datosTransferenciaLabel: 'Alias / CBU / CVU',
    prefijoTelefono: '+54 9',
    placeholderTelefono: '+54 9 11 1234-5678',
    placeholderDocumento: 'Ej: 38452910 o 20-38452910-4',
    placeholderAlias: 'EJ: MI.DOJO.MP',
    placeholderCbu: '0000003100084920174625 (22 dígitos)',
    placeholderPagadorAlt: 'Ej: Marta Quiroga o 27-21458930-4 (Enter)',
    metodoEfectivoTatami: 'Efectivo ARS en tatami',
    textos: {
      contanosDojo: 'Contanos sobre tu Dojo',
      ayudaWhatsappDojo:
        'Tus alumnos verán un botón para escribirte directo si tienen dudas, y vos podrás enviarles recordatorios en 1 clic.',
      dondeRecibesPagos: '¿Dónde recibís los pagos?',
      pasoDondeCobras: 'Dónde cobrás',
      conectaGmail: 'Conectá tu Gmail en 1 clic',
      conectaCorreoDesc:
        'Conectá el correo donde te avisa tu banco para confirmar las cuotas de tus alumnos sin revisar comprobantes uno por uno.',
      desconectarCuandoQuieras: 'Acceso de solo lectura · Podés desconectarlo cuando quieras',
      opcionAlternativaCorreo:
        '¿Usás Outlook, Hotmail o correo corporativo? Ver opción alternativa',
      pasoReenvio1: 'Abrí tu correo y entrá a',
      pasoReenvio2:
        'Creá una regla para reenviar los avisos de tu banco hacia el correo que copiaste arriba.',
      pasoReenvio3: 'Guardá la regla y los pagos entrarán automáticamente a tu panel.',
      siguePasosConfig:
        'Seguí estos 4 pasos simples para dejar tu academia cobrando y verificando pagos sola.',
      ingresaDocumento: 'Ingresá tu DNI para ver tu cuota',
      seleccionaBanco: 'Seleccioná tu banco...',
      tocaCambiarImagen: 'Tocá para cambiar imagen',
      estasAlDiaDesc: 'No tenés cuotas pendientes en este momento. ¡Nos vemos en el tatami!',
      aTasaBcv: 'a tasa BCV',
    },
  },
};

export function bancoPerteneceAPais(banco, pais = 'VE') {
  if (!banco) return false;
  const reg = getRegionalConfig(pais);
  const norm = String(banco).trim().toLowerCase();
  return reg.bancos.some((b) => b.toLowerCase() === norm || b.toLowerCase().includes(norm));
}

export function getRegionalConfig(pais = 'VE') {
  return String(pais || 'VE').toUpperCase() === 'AR'
    ? REGIONAL_CONFIG.AR
    : REGIONAL_CONFIG.VE;
}

/**
 * Parsea `dojo.datosPagoMovil` (JSON estructurado o texto plano) devolviendo un objeto seguro.
 */
export function parseDatosPagoMovil(raw, bancoDefault = BANCOS_VENEZUELA[1]) {
  const base = {
    banco: bancoDefault || BANCOS_VENEZUELA[0],
    telefono: '',
    cedulaRif: '',
    zelleEmail: '',
    metodosHabilitados: ['Pago Móvil Interbancario', 'Efectivo USD / EUR en tatami'],
  };

  if (!raw) return base;

  if (typeof raw === 'object') {
    return {
      ...base,
      ...raw,
      metodosHabilitados: Array.isArray(raw.metodosHabilitados)
        ? raw.metodosHabilitados
        : base.metodosHabilitados,
    };
  }

  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return {
        ...base,
        ...parsed,
        metodosHabilitados: Array.isArray(parsed.metodosHabilitados)
          ? parsed.metodosHabilitados
          : base.metodosHabilitados,
      };
    }
  } catch {
    // Si era un string simple previo, colocarlo en teléfono/resumen
    return {
      ...base,
      telefono: String(raw),
    };
  }

  return base;
}

export function serializeDatosPagoMovil(datosObj) {
  if (!datosObj) return null;
  return JSON.stringify({
    banco: String(datosObj.banco || '').trim(),
    telefono: String(datosObj.telefono || '').trim(),
    cedulaRif: String(datosObj.cedulaRif || '').trim().toUpperCase(),
    zelleEmail: String(datosObj.zelleEmail || '').trim(),
    metodosHabilitados: Array.isArray(datosObj.metodosHabilitados)
      ? datosObj.metodosHabilitados
      : ['Pago Móvil Interbancario'],
  });
}

export function formatearResumenPagoMovil(raw) {
  const pm = parseDatosPagoMovil(raw);
  const partes = [pm.banco, pm.telefono, pm.cedulaRif].filter(Boolean);
  return partes.join(' · ');
}

function parseNumeroSeguroLocal(valorRaw, decimales = 2) {
  const factor = 10 ** decimales;
  if (typeof valorRaw === 'number') {
    return Number.isFinite(valorRaw) && valorRaw > 0 ? Math.round(valorRaw * factor) / factor : 0;
  }
  if (!valorRaw) return 0;
  let limpio = String(valorRaw)
    .replace(/(?:Bs\.?|VES|USD|ARS|EUR|€|\$|\s)/gi, '')
    .replace(/[^0-9.,-]/g, '')
    .trim();
  if (!limpio) return 0;
  const tienePunto = limpio.includes('.');
  const tieneComa = limpio.includes(',');
  if (tienePunto && tieneComa) {
    limpio =
      limpio.lastIndexOf(',') > limpio.lastIndexOf('.')
        ? limpio.replace(/\./g, '').replace(',', '.')
        : limpio.replace(/,/g, '');
  } else if (tieneComa) {
    const p = limpio.split(',');
    limpio = p.length === 2 && p[1].length <= Math.max(2, decimales) ? `${p[0]}.${p[1]}` : limpio.replace(/,/g, '');
  } else if (tienePunto) {
    const p = limpio.split('.');
    if (p.length > 2) limpio = limpio.replace(/\./g, '');
    else if (p.length === 2 && p[1].length === 3 && p[0] !== '0') limpio = `${p[0]}${p[1]}`;
  }
  const n = Number.parseFloat(limpio);
  return Number.isFinite(n) && n > 0 ? Math.round(n * factor) / factor : 0;
}

/**
 * Calcula la equivalencia automática en Bolívares (`Bs.`) cuando un dojo en Venezuela
 * cobra en USD BCV (`tasaBcv`) o EUR BCV (`tasaEuro`).
 */
export function calcularEquivalenciaBolivares(monto, moneda, tasaBcv, tasaEuro) {
  const base = parseNumeroSeguroLocal(monto, 2);
  if (!Number.isFinite(base) || base <= 0) return null;

  const codMoneda = String(moneda || 'USD').toUpperCase();
  const tasaUsd = parseNumeroSeguroLocal(tasaBcv, 4);
  if (codMoneda === 'USD' && tasaUsd > 0) {
    return {
      montoVes: Number((base * tasaUsd).toFixed(2)),
      tasa: tasaUsd,
      etiquetaTasa: `Tasa BCV: Bs. ${tasaUsd.toLocaleString('es-VE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
      })} / USD`,
    };
  }

  const tasaEur = parseNumeroSeguroLocal(tasaEuro, 4);
  if (codMoneda === 'EUR' && tasaEur > 0) {
    return {
      montoVes: Number((base * tasaEur).toFixed(2)),
      tasa: tasaEur,
      etiquetaTasa: `Tasa BCV Euro: Bs. ${tasaEur.toLocaleString('es-VE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
      })} / EUR`,
    };
  }

  return null;
}
