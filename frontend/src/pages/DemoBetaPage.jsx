import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  LayoutDashboard,
  Loader2,
  Mail,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useToast } from '../context/ToastContext.jsx';
import { CONTACTO_BETA } from '../utils/contactoBeta.js';
import { formatCurrency } from '../utils/formatters.js';

const DEMO_DATA = {
  VE: {
    dojoNombre: 'Dojo Caracas BJJ (Demo)',
    pais: 'VE',
    moneda: 'USD',
    tasaBcv: 939.92,
    cuotaBase: 30,
    cuotaBs: 28197.6,
    gmailDemo: 'pagos.dojocaracas@gmail.com',
    banco: '0134 - Banesco',
    pagoMovil: {
      banco: '0134 - Banesco',
      telefono: '0412-5550199',
      cedula: 'V-18456789',
    },
    resumen: {
      cobrado: 90,
      pendiente: 90,
    },
    alertas: [
      {
        id: 'al-ve-1',
        nombre: 'Carlos Mendoza',
        doc: 'V-24.891.023',
        monto: 30,
        montoBs: 28197.6,
        referencia: '849201',
        tipo: 'ALERTA_DUPLICADO',
        etiqueta: 'Referencia ya usada en otro pago',
        motivo: 'La referencia #849201 ya fue verificada en la cuota de otro alumno.',
      },
    ],
    porCobrar: [
      {
        id: 'pc-ve-1',
        nombre: 'Valentina Rojas',
        doc: 'V-27.114.502',
        monto: 30,
        montoBs: 28197.6,
        esVencido: true,
        etiqueta: 'Vencida (día 10)',
      },
      {
        id: 'pc-ve-2',
        nombre: 'Gabriel Castillo',
        doc: 'V-29.403.118',
        monto: 30,
        montoBs: 28197.6,
        esVencido: false,
        etiqueta: 'Pendiente este mes',
      },
    ],
    confirmados: [
      {
        id: 'cf-ve-1',
        nombre: 'Andrés Silva',
        monto: 30,
        montoBs: 28197.6,
        banco: 'Banesco (Pago Móvil)',
        referencia: '992418',
        fecha: 'Hoy · 09:14',
        nota: 'Verificado automáticamente',
      },
      {
        id: 'cf-ve-2',
        nombre: 'Sofía Herrera',
        monto: 30,
        montoBs: 28197.6,
        banco: 'Banco de Venezuela (BDV)',
        referencia: '441820',
        fecha: 'Ayer · 18:42',
        nota: 'Pagado por familiar (Mamá)',
      },
      {
        id: 'cf-ve-3',
        nombre: 'Mateo Navarro',
        monto: 30,
        montoBs: null,
        banco: 'Binance Pay (USDT)',
        referencia: 'BP-309184',
        fecha: 'Hace 2 días',
        nota: 'Verificado automáticamente',
      },
    ],
    alumnoPortal: {
      nombre: 'Valentina Rojas',
      docParcial: '***.***.502',
      periodo: 'Diciembre 2026',
      referenciaEjemplo: '782341',
      bancoEjemplo: '0102 - Banco de Venezuela (BDV)',
    },
  },
  AR: {
    dojoNombre: 'Academia Palermo BJJ (Demo)',
    pais: 'AR',
    moneda: 'ARS',
    tasaBcv: null,
    cuotaBase: 35000,
    cuotaBs: null,
    gmailDemo: 'cobros.palermobjj@gmail.com',
    banco: 'Mercado Pago',
    aliasCbu: 'PALERMO.BJJ.MP',
    cbuCvu: '0000003100048291048291',
    resumen: {
      cobrado: 105000,
      pendiente: 105000,
    },
    alertas: [
      {
        id: 'al-ar-1',
        nombre: 'Lucas Fernández',
        doc: '36.901.245',
        monto: 35000,
        montoBs: null,
        referencia: '1203948',
        tipo: 'ALERTA_MONTO_DIFERENTE',
        etiqueta: 'Monto diferente al esperado',
        motivo: 'El banco acreditó $ 25.000,00 en lugar de $ 35.000,00.',
      },
    ],
    porCobrar: [
      {
        id: 'pc-ar-1',
        nombre: 'Camila Pereyra',
        doc: '39.442.190',
        monto: 35000,
        montoBs: null,
        esVencido: true,
        etiqueta: 'Vencida (día 10)',
      },
      {
        id: 'pc-ar-2',
        nombre: 'Julián Acosta',
        doc: '41.209.883',
        monto: 35000,
        montoBs: null,
        esVencido: false,
        etiqueta: 'Pendiente este mes',
      },
    ],
    confirmados: [
      {
        id: 'cf-ar-1',
        nombre: 'Bautista Gómez',
        monto: 35000,
        montoBs: null,
        banco: 'Banco Galicia',
        referencia: '8847210',
        fecha: 'Hoy · 10:05',
        nota: 'Match por Titular Alternativo (Mamá)',
      },
      {
        id: 'cf-ar-2',
        nombre: 'Martina Sosa',
        monto: 35000,
        montoBs: null,
        banco: 'Mercado Pago',
        referencia: '91028374',
        fecha: 'Ayer · 19:20',
        nota: 'Verificado automáticamente',
      },
      {
        id: 'cf-ar-3',
        nombre: 'Federico Ruiz',
        monto: 35000,
        montoBs: null,
        banco: 'Brubank',
        referencia: '5510293',
        fecha: 'Hace 2 días',
        nota: 'Verificado automáticamente',
      },
    ],
    alumnoPortal: {
      nombre: 'Camila Pereyra',
      docParcial: '***.***.190',
      periodo: 'Diciembre 2026',
      referenciaEjemplo: '91028374',
      bancoEjemplo: 'Mercado Pago',
    },
  },
};

export default function DemoBetaPage() {
  const { showToast } = useToast();
  const [pais, setPais] = useState('VE');
  const [vista, setVista] = useState('ADMIN'); // 'ADMIN' | 'PORTAL'
  const [tabAdmin, setTabAdmin] = useState('ALERTAS'); // 'ALERTAS' | 'POR_COBRAR' | 'CONFIRMADOS'
  const [copiadoCampo, setCopiadoCampo] = useState(null);
  const [estadoSimulacionPortal, setEstadoSimulacionPortal] = useState('FORM'); // 'FORM' | 'VERIFICANDO' | 'VERIFICADO'

  const data = DEMO_DATA[pais];

  const avisarSoloLectura = (titulo, descripcion) => {
    showToast({
      type: 'info',
      title: titulo || 'Vista previa Beta (solo lectura)',
      message:
        descripcion ||
        'En tu academia real esta acción se ejecuta al instante. Solicita acceso por WhatsApp para activarla.',
    });
  };

  const handleCopiarDato = async (clave, valor) => {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiadoCampo(clave);
      setTimeout(() => setCopiadoCampo(null), 1800);
    } catch {
      avisarSoloLectura('Dato de prueba', `Valor: ${valor}`);
    }
  };

  const handleSimularPagoPortal = (e) => {
    e.preventDefault();
    setEstadoSimulacionPortal('VERIFICANDO');
    setTimeout(() => {
      setEstadoSimulacionPortal('VERIFICADO');
    }, 1500);
  };

  const cambiarPais = (nuevoPais) => {
    setPais(nuevoPais);
    setEstadoSimulacionPortal('FORM');
  };

  return (
    <div className="min-h-screen bg-slate-100/80 text-slate-900">
      {/* Barra superior fija de Demo Beta */}
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-[#0F172A] text-white shadow-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Volver</span>
            </Link>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-300 ring-1 ring-inset ring-amber-400/30">
              <Eye className="h-3.5 w-3.5" />
              <span>Vista previa Beta (solo lectura)</span>
            </span>
          </div>

          {/* Selector rápido de País (VE / AR) y Vista (Dojo / Alumno) */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
              <button
                type="button"
                onClick={() => cambiarPais('VE')}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  pais === 'VE'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                🇻🇪 Venezuela
              </button>
              <button
                type="button"
                onClick={() => cambiarPais('AR')}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  pais === 'AR'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                🇦🇷 Argentina
              </button>
            </div>

            <div className="inline-flex rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
              <button
                type="button"
                onClick={() => setVista('ADMIN')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  vista === 'ADMIN'
                    ? 'bg-white text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                <span>Panel Dojo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setVista('PORTAL');
                  setEstadoSimulacionPortal('FORM');
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  vista === 'PORTAL'
                    ? 'bg-white text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>Portal Alumno</span>
              </button>
            </div>

            <a
              href={CONTACTO_BETA.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 shadow-sm transition hover:bg-emerald-400"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Solicitar acceso</span>
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {vista === 'ADMIN' ? (
          <div className="space-y-6">
            {/* Cabecera del Dojo Demo */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-extrabold text-slate-900">{data.dojoNombre}</h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                    <Mail className="h-3 w-3" />
                    Gmail conectado ({data.gmailDemo})
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  Diciembre 2026 · Cobrado:{' '}
                  <strong className="text-emerald-700">
                    {formatCurrency(data.resumen.cobrado, data.moneda, data.pais)}
                  </strong>{' '}
                  · Por cobrar:{' '}
                  <strong className="text-rose-600">
                    {formatCurrency(data.resumen.pendiente, data.moneda, data.pais)}
                  </strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {pais === 'VE' && (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-bold text-emerald-900">
                    <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Tasa BCV hoy: Bs. 939,92 / USD</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setVista('PORTAL')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
                >
                  <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Ver como alumno</span>
                </button>
              </div>
            </div>

            {/* 3 Pestañas orientadas a acción */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setTabAdmin('ALERTAS')}
                className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                  tabAdmin === 'ALERTAS'
                    ? 'border-rose-500 bg-rose-50/70 ring-1 ring-rose-500'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="h-5 w-5 text-rose-600" />
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">Alertas de Pago</p>
                    <p className="text-[11px] text-slate-500">Duplicados o diferencias</p>
                  </div>
                </div>
                <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-xs font-extrabold text-white">
                  {data.alertas.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTabAdmin('POR_COBRAR')}
                className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                  tabAdmin === 'POR_COBRAR'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <MessageCircle
                    className={`h-5 w-5 ${
                      tabAdmin === 'POR_COBRAR' ? 'text-emerald-400' : 'text-amber-600'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-extrabold">Por Cobrar</p>
                    <p
                      className={`text-[11px] ${
                        tabAdmin === 'POR_COBRAR' ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      Recordatorio en 1 clic
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                    tabAdmin === 'POR_COBRAR'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {data.porCobrar.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTabAdmin('CONFIRMADOS')}
                className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                  tabAdmin === 'CONFIRMADOS'
                    ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">Pagos Confirmados</p>
                    <p className="text-[11px] text-slate-500">Verificados automáticamente</p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800">
                  {data.confirmados.length}
                </span>
              </button>
            </div>

            {/* Contenido de la pestaña seleccionada */}
            {tabAdmin === 'ALERTAS' && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {data.alertas.map((al) => (
                  <div
                    key={al.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-rose-200 bg-white p-5 shadow-sm"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-800">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            {al.etiqueta}
                          </span>
                          <h3 className="mt-2 text-base font-extrabold text-slate-900">
                            {al.nombre}
                          </h3>
                          <p className="text-xs text-slate-500">{al.doc}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-base font-extrabold text-slate-900">
                            {formatCurrency(al.monto, data.moneda, data.pais)}
                          </p>
                          {al.montoBs && (
                            <p className="text-[11px] font-bold text-emerald-700">
                              ({formatCurrency(al.montoBs, 'VES', 'VE')} BCV)
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs text-slate-600">
                        <p>
                          <strong className="text-slate-800">Referencia reportada:</strong>{' '}
                          <span className="font-mono">#{al.referencia}</span>
                        </p>
                        <p className="mt-1 font-medium text-rose-700">{al.motivo}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() =>
                          avisarSoloLectura(
                            'Aviso de error por WhatsApp (Demo)',
                            `En producción abre WhatsApp con un mensaje respetuoso avisando a ${al.nombre} sobre la referencia #${al.referencia}.`
                          )
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-rose-700"
                      >
                        <MessageCircle className="h-4 w-4" />
                        Avisar error por WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => avisarSoloLectura()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        Escribirle directo
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tabAdmin === 'POR_COBRAR' && (
              <div className="space-y-3">
                {data.porCobrar.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-extrabold text-slate-900">{item.nombre}</h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            item.esVencido
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {item.etiqueta}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.doc} ·{' '}
                        <strong className="text-slate-800">
                          {formatCurrency(item.monto, data.moneda, data.pais)}
                        </strong>
                        {item.montoBs && (
                          <span className="ml-1 font-semibold text-emerald-700">
                            ({formatCurrency(item.montoBs, 'VES', 'VE')} a tasa BCV)
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          avisarSoloLectura(
                            'Recordatorio por WhatsApp (Demo)',
                            `En tu cuenta real se abre WhatsApp listo para ${item.nombre} con el monto exacto, datos bancarios y link directo de pago.`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Enviar cobro por WhatsApp
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tabAdmin === 'CONFIRMADOS' && (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="divide-y divide-slate-100">
                  {data.confirmados.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-3">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                        <div>
                          <p className="text-sm font-extrabold text-slate-900">{item.nombre}</p>
                          <p className="text-xs text-slate-500">
                            {item.banco} · Ref. <span className="font-mono">#{item.referencia}</span>{' '}
                            · {item.fecha}
                          </p>
                          <span className="mt-1 inline-block rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            {item.nota}
                          </span>
                        </div>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-sm font-extrabold text-slate-900">
                          {formatCurrency(item.monto, data.moneda, data.pais)}
                        </p>
                        {item.montoBs && (
                          <p className="text-[11px] font-semibold text-emerald-700">
                            {formatCurrency(item.montoBs, 'VES', 'VE')} BCV
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* VISTA 2: PORTAL DEL ALUMNO (MÓVIL DEMO) */
          <div className="mx-auto w-full max-w-[430px] space-y-4">
            <div className="flex items-center gap-3 px-1">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0F172A] text-lg shadow-sm">
                🥋
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-base font-extrabold text-slate-900">
                  {data.dojoNombre}
                </h1>
                <p className="text-xs text-slate-500">
                  Portal del alumno (Demo) · {pais === 'VE' ? '🇻🇪 Venezuela' : '🇦🇷 Argentina'}
                </p>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              {estadoSimulacionPortal === 'FORM' && (
                <>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-semibold text-slate-500">
                      {data.alumnoPortal.nombre} ({data.alumnoPortal.docParcial})
                    </p>
                    <p className="mt-1 text-2xl font-extrabold text-slate-900">
                      {formatCurrency(data.cuotaBase, data.moneda, data.pais)}
                    </p>
                    {pais === 'VE' && data.cuotaBs && (
                      <p className="mt-0.5 text-xs font-bold text-emerald-700">
                        ≈ {formatCurrency(data.cuotaBs, 'VES', 'VE')} a tasa BCV (Bs. 939,92)
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-slate-500">
                      Cuota {data.alumnoPortal.periodo}
                    </p>
                  </div>

                  {/* Tarjeta de datos bancarios con botón Copiar real */}
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2.5">
                    <p className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900">
                      <Building2 className="h-4 w-4 text-emerald-700" />
                      <span>
                        {pais === 'VE'
                          ? 'Datos de Pago Móvil del Dojo'
                          : 'Datos para Transferencia / Mercado Pago'}
                      </span>
                    </p>

                    {pais === 'VE' ? (
                      <div className="space-y-2 text-xs">
                        {[
                          { k: 'banco', label: 'Banco', val: data.pagoMovil.banco },
                          { k: 'tel', label: 'Teléfono', val: data.pagoMovil.telefono },
                          { k: 'ci', label: 'Cédula', val: data.pagoMovil.cedula },
                        ].map((row) => (
                          <div
                            key={row.k}
                            className="flex items-center justify-between rounded-xl bg-white px-3 py-2 border border-emerald-100"
                          >
                            <div>
                              <span className="text-[10px] font-semibold text-slate-400 block">
                                {row.label}
                              </span>
                              <span className="font-mono font-bold text-slate-900">{row.val}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopiarDato(row.k, row.val)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                            >
                              {copiadoCampo === row.k ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  ¡Copiado!
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copiar
                                </>
                              )}
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {[
                          { k: 'alias', label: 'Alias', val: data.aliasCbu },
                          { k: 'cvu', label: 'CVU / CBU', val: data.cbuCvu },
                        ].map((row) => (
                          <div
                            key={row.k}
                            className="flex items-center justify-between rounded-xl bg-white px-3 py-2 border border-emerald-100"
                          >
                            <div className="min-w-0 pr-2">
                              <span className="text-[10px] font-semibold text-slate-400 block">
                                {row.label}
                              </span>
                              <span className="block truncate font-mono font-bold text-slate-900">
                                {row.val}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopiarDato(row.k, row.val)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                            >
                              {copiadoCampo === row.k ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  ¡Copiado!
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copiar
                                </>
                              )}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Formulario simulado */}
                  <form onSubmit={handleSimularPagoPortal} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Últimos dígitos de referencia (ejemplo precargado)
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={data.alumnoPortal.referenciaEjemplo}
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-sm font-bold text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Banco de origen
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={data.alumnoPortal.bancoEjemplo}
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-800"
                      />
                    </div>

                    <button
                      type="submit"
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Simular verificación automática</span>
                    </button>
                  </form>
                </>
              )}

              {estadoSimulacionPortal === 'VERIFICANDO' && (
                <div className="py-10 text-center space-y-3">
                  <Loader2 className="h-10 w-10 animate-spin text-emerald-600 mx-auto" />
                  <h2 className="text-base font-extrabold text-slate-900">
                    Verificando tu pago con el banco...
                  </h2>
                  <p className="text-xs text-slate-500">
                    Buscando la referencia #{data.alumnoPortal.referenciaEjemplo} en el correo
                    bancario del dojo.
                  </p>
                </div>
              )}

              {estadoSimulacionPortal === 'VERIFICADO' && (
                <div className="py-6 text-center space-y-4">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      ¡Pago verificado automáticamente!
                    </h2>
                    <p className="mt-1 text-xs text-slate-600">
                      La cuota de <strong>{data.alumnoPortal.nombre}</strong> quedó marcada al día
                      sin que el profesor tuviera que revisar capturas.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEstadoSimulacionPortal('FORM')}
                      className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Probar nuevamente
                    </button>
                    <a
                      href={CONTACTO_BETA.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Quiero esto para mi academia</span>
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Banner inferior de invitación Beta */}
        <div className="mt-10 rounded-3xl border border-slate-800 bg-[#0F172A] p-6 text-white shadow-xl sm:flex sm:items-center sm:justify-between sm:p-7">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              Acceso Beta Privada · {CONTACTO_BETA.nombre}
            </p>
            <h2 className="mt-1 text-lg font-extrabold text-white">
              ¿Quieres activar TatamiPay en tu academia?
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Escríbenos por WhatsApp ({CONTACTO_BETA.whatsappDisplay}) o al correo{' '}
              {CONTACTO_BETA.email} y te activamos tu dojo con soporte personalizado.
            </p>
          </div>
          <div className="mt-4 flex shrink-0 flex-wrap gap-2.5 sm:mt-0">
            <a
              href={CONTACTO_BETA.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Solicitar acceso por WhatsApp</span>
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
