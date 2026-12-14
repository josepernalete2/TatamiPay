import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Landmark,
  Loader2,
  Mail,
  MessageCircle,
  Plug,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import api from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import {
  REGIONAL_CONFIG,
  calcularEquivalenciaBolivares,
  formatearResumenPagoMovil,
  getRegionalConfig,
  parseDatosPagoMovil,
  serializeDatosPagoMovil,
} from '../../utils/regionalConfig.js';
import { formatCurrency } from '../../utils/formatters.js';

const PRESETS_IMAP = [
  { id: 'gmail', label: 'Gmail (Gratis)', host: 'imap.gmail.com', port: 993 },
  { id: 'outlook', label: 'Outlook / Hotmail', host: 'outlook.office365.com', port: 993 },
  { id: 'otro', label: 'Otro servidor IMAP', host: '', port: 993 },
];

export default function ConfiguracionDojoTab({
  dojo,
  slugDojo,
  buzonActivo = false,
  estadoAutomatizacion,
  subTabInicial = 'COBRO',
  onConfigActualizada,
}) {
  const { showToast } = useToast();
  const [subTab, setSubTab] = useState(subTabInicial);

  useEffect(() => {
    setSubTab(subTabInicial);
  }, [subTabInicial]);

  // 1. Datos de Cobro
  const [pais, setPais] = useState('VE');
  const [moneda, setMoneda] = useState('USD');
  const [tasaBcv, setTasaBcv] = useState('');
  const [tasaEuro, setTasaEuro] = useState('');
  const [nombre, setNombre] = useState('');
  const [cuotaMensualBase, setCuotaMensualBase] = useState('');
  const [diaVencimientoDefault, setDiaVencimientoDefault] = useState('10');
  const [bancoPrincipal, setBancoPrincipal] = useState('');
  const [aliasCbu, setAliasCbu] = useState('');
  const [cbuCvu, setCbuCvu] = useState('');
  const [pmBanco, setPmBanco] = useState(REGIONAL_CONFIG.VE.bancos[1]);
  const [pmTelefono, setPmTelefono] = useState('');
  const [pmCedulaRif, setPmCedulaRif] = useState('');
  const [pmZelleEmail, setPmZelleEmail] = useState('');
  const [actualizarCuotasPendientes, setActualizarCuotasPendientes] = useState(false);

  // 2. Correo Automático (IMAP propio gratis)
  const [imapHost, setImapHost] = useState('imap.gmail.com');
  const [imapPort, setImapPort] = useState('993');
  const [imapUser, setImapUser] = useState('');
  const [imapPassword, setImapPassword] = useState('');
  const [mostrarPassImap, setMostrarPassImap] = useState(false);
  const [probandoImap, setProbandoImap] = useState(false);
  const [resultadoPruebaImap, setResultadoPruebaImap] = useState(null);

  // 3. WhatsApp
  const [telefonoWhatsapp, setTelefonoWhatsapp] = useState('');

  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!dojo) return;
    const p = dojo.pais === 'AR' ? 'AR' : 'VE';
    const reg = getRegionalConfig(p);
    setPais(p);
    setMoneda(dojo.moneda || reg.monedaDefault);
    setTasaBcv(dojo.tasaBcv ? String(dojo.tasaBcv) : '');
    setTasaEuro(dojo.tasaEuro ? String(dojo.tasaEuro) : '');
    setNombre(dojo.nombre || '');
    setCuotaMensualBase(String(dojo.cuotaMensualBase ?? (p === 'AR' ? '35000' : '30')));
    setDiaVencimientoDefault(String(dojo.diaVencimientoDefault ?? '10'));
    setBancoPrincipal(dojo.bancoPrincipal || reg.bancos[0]);
    setAliasCbu(dojo.aliasCbu || '');
    setCbuCvu(dojo.cbuCvu || '');
    setTelefonoWhatsapp(dojo.telefonoWhatsapp || '');

    setImapHost(dojo.imapHost || 'imap.gmail.com');
    setImapPort(String(dojo.imapPort || 993));
    setImapUser(dojo.imapUser || dojo.emailReceptor || '');
    setImapPassword('');
    setResultadoPruebaImap(null);

    if (p === 'VE') {
      const pm = parseDatosPagoMovil(dojo.datosPagoMovil, dojo.bancoPrincipal || reg.bancos[1]);
      setPmBanco(pm.banco || dojo.bancoPrincipal || reg.bancos[1]);
      setPmTelefono(pm.telefono || '');
      setPmCedulaRif(pm.cedulaRif || '');
      setPmZelleEmail(pm.zelleEmail || '');
    }
  }, [dojo]);

  const reg = getRegionalConfig(pais);
  const whatsappConectado = String(dojo?.telefonoWhatsapp || '').replace(/\D/g, '').length >= 8;
  const imapPropioConectado = Boolean(dojo?.imapConfigurado);

  const handleCambioPais = (nuevoPais) => {
    const nuevoReg = getRegionalConfig(nuevoPais);
    setPais(nuevoPais);
    setMoneda(nuevoReg.monedaDefault);
    setBancoPrincipal(nuevoReg.bancos[0]);
    if (nuevoPais === 'VE' && !pmBanco) setPmBanco(nuevoReg.bancos[1]);
  };

  const guardarCobro = async (e) => {
    e.preventDefault();
    setGuardando(true);
    try {
      const datosPagoMovilObj =
        pais === 'VE'
          ? {
              banco: pmBanco,
              telefono: pmTelefono.trim(),
              cedulaRif: pmCedulaRif.trim().toUpperCase(),
              zelleEmail: pmZelleEmail.trim(),
              metodosHabilitados: REGIONAL_CONFIG.VE.metodosPago,
            }
          : null;

      const aliasFinal =
        pais === 'VE'
          ? aliasCbu.trim() || formatearResumenPagoMovil(datosPagoMovilObj)
          : aliasCbu.trim().toUpperCase();

      await api.actualizarConfiguracionDojo(slugDojo, {
        nombre: nombre.trim(),
        pais,
        moneda,
        tasaBcv: pais === 'VE' && tasaBcv ? Number(tasaBcv) : null,
        tasaEuro: pais === 'VE' && tasaEuro ? Number(tasaEuro) : null,
        datosPagoMovil: pais === 'VE' ? serializeDatosPagoMovil(datosPagoMovilObj) : null,
        identificadorFiscalLabel: reg.documentoLabel,
        datosTransferenciaLabel: reg.datosPagoLabel,
        cuotaMensualBase: Number(cuotaMensualBase),
        diaVencimientoDefault: Number(diaVencimientoDefault),
        bancoPrincipal: bancoPrincipal.trim(),
        aliasCbu: aliasFinal,
        cbuCvu: cbuCvu.trim(),
        actualizarCuotasPendientesMesActual: actualizarCuotasPendientes,
      });

      showToast({
        type: 'success',
        title: 'Datos de cobro guardados',
        message: 'El portal del alumno ya muestra tus datos actualizados.',
      });
      setActualizarCuotasPendientes(false);
      onConfigActualizada?.();
    } catch (err) {
      showToast({ type: 'error', title: 'Error al guardar', message: err.message });
    } finally {
      setGuardando(false);
    }
  };

  const handleProbarImap = async () => {
    setProbandoImap(true);
    setResultadoPruebaImap(null);
    try {
      const res = await api.probarConexionImap(slugDojo, {
        imapHost: imapHost.trim(),
        imapPort: Number(imapPort) || 993,
        imapUser: imapUser.trim(),
        imapPassword: imapPassword.trim() || undefined,
      });
      setResultadoPruebaImap({ ok: true, mensaje: res.mensaje });
      showToast({ type: 'success', title: '¡Conexión exitosa!', message: res.mensaje });
    } catch (err) {
      setResultadoPruebaImap({ ok: false, mensaje: err.message });
      showToast({ type: 'error', title: 'No se pudo conectar', message: err.message });
    } finally {
      setProbandoImap(false);
    }
  };

  const guardarImap = async (e) => {
    e.preventDefault();
    if (!imapUser.trim()) {
      showToast({ type: 'error', title: 'Ingresá tu correo electrónico' });
      return;
    }
    if (!imapPropioConectado && !imapPassword.trim()) {
      showToast({
        type: 'error',
        title: 'Falta la Contraseña de Aplicación',
        message: 'Pegá la clave de 16 caracteres generada en tu cuenta de Google/Outlook.',
      });
      return;
    }

    setGuardando(true);
    try {
      await api.actualizarConfiguracionDojo(slugDojo, {
        imapHost: imapHost.trim() || 'imap.gmail.com',
        imapPort: Number(imapPort) || 993,
        imapUser: imapUser.trim().toLowerCase(),
        emailReceptor: imapUser.trim().toLowerCase(),
        ...(imapPassword.trim() ? { imapPassword: imapPassword.trim() } : {}),
      });
      setImapPassword('');
      showToast({
        type: 'success',
        title: 'Correo bancario conectado',
        message: 'TatamiPay revisará tus notificaciones bancarias automáticamente cada 90 segundos.',
      });
      onConfigActualizada?.();
    } catch (err) {
      showToast({ type: 'error', title: 'Error al guardar correo', message: err.message });
    } finally {
      setGuardando(false);
    }
  };

  const desconectarImap = async () => {
    setGuardando(true);
    try {
      await api.actualizarConfiguracionDojo(slugDojo, { desconectarImap: true });
      setImapPassword('');
      setResultadoPruebaImap(null);
      showToast({ type: 'info', title: 'Correo desconectado' });
      onConfigActualizada?.();
    } catch (err) {
      showToast({ type: 'error', title: 'Error al desconectar', message: err.message });
    } finally {
      setGuardando(false);
    }
  };

  const guardarWhatsapp = async (e) => {
    e.preventDefault();
    setGuardando(true);
    try {
      await api.actualizarConfiguracionDojo(slugDojo, {
        telefonoWhatsapp: telefonoWhatsapp.trim() || null,
      });
      showToast({
        type: 'success',
        title: 'WhatsApp guardado',
        message: telefonoWhatsapp.trim()
          ? 'Tus alumnos ya verán el botón para avisarte por WhatsApp al pagar.'
          : 'Número de WhatsApp desvinculado.',
      });
      onConfigActualizada?.();
    } catch (err) {
      showToast({ type: 'error', title: 'Error al guardar WhatsApp', message: err.message });
    } finally {
      setGuardando(false);
    }
  };

  const equivPreview =
    pais === 'VE'
      ? calcularEquivalenciaBolivares(cuotaMensualBase, moneda, tasaBcv, tasaEuro)
      : null;

  return (
    <div className="space-y-5">
      {/* 3 Sub-pestañas limpias */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-200/70 p-1">
        {[
          { id: 'COBRO', label: '1. Datos de Cobro', icon: Landmark },
          { id: 'CORREO', label: '2. Correo Automático (Gratis)', icon: Mail },
          { id: 'WHATSAPP', label: '3. Tu WhatsApp', icon: MessageCircle },
        ].map((tab) => {
          const Icon = tab.icon;
          const activo = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                activo
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ===================================================================
          SUB-TAB 1: DATOS DE COBRO Y MODALIDAD REGIONAL
          =================================================================== */}
      {subTab === 'COBRO' && (
        <form
          onSubmit={guardarCobro}
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5 max-w-3xl"
        >
          {/* Selector de País VE / AR */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Modalidad Regional
            </label>
            <div className="grid grid-cols-2 gap-3">
              {['VE', 'AR'].map((code) => {
                const cfg = REGIONAL_CONFIG[code];
                const sel = pais === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleCambioPais(code)}
                    className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                      sel
                        ? 'border-emerald-500 bg-emerald-50/70 text-slate-900 ring-1 ring-emerald-500'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span className="text-2xl">{cfg.bandera}</span>
                    <div>
                      <p className="text-sm font-bold">{cfg.nombre}</p>
                      <p className="text-[11px] text-slate-500">
                        {code === 'VE' ? 'Pago Móvil · USD/Bs/EUR' : 'Alias/CBU · ARS'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nombre del Dojo
              </label>
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Moneda de cobro
              </label>
              <select
                value={moneda}
                onChange={(e) => setMoneda(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white focus:border-emerald-500 focus:outline-none"
              >
                {reg.monedas.map((m) => (
                  <option key={m.codigo} value={m.codigo}>
                    {m.etiqueta}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cuota Mensual ({moneda})
              </label>
              <input
                type="number"
                step="any"
                min="1"
                required
                value={cuotaMensualBase}
                onChange={(e) => setCuotaMensualBase(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
              {equivPreview && (
                <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                  Equivalente actual: {equivPreview.formateado}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Día límite de pago (1 al 28)
              </label>
              <input
                type="number"
                min="1"
                max="28"
                required
                value={diaVencimientoDefault}
                onChange={(e) => setDiaVencimientoDefault(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Pasado este día, quien no pagó pasa automáticamente a Insolvente.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Banco Principal
              </label>
              <select
                value={bancoPrincipal}
                onChange={(e) => setBancoPrincipal(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white focus:border-emerald-500 focus:outline-none"
              >
                {reg.bancos.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Campos específicos de Venezuela */}
          {pais === 'VE' ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Datos de Pago Móvil y Tasas BCV (Venezuela)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Banco Pago Móvil
                  </label>
                  <select
                    value={pmBanco}
                    onChange={(e) => setPmBanco(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                  >
                    {REGIONAL_CONFIG.VE.bancos.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Teléfono Pago Móvil
                  </label>
                  <input
                    type="text"
                    value={pmTelefono}
                    onChange={(e) => setPmTelefono(e.target.value)}
                    placeholder="0414-1234567"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cédula / RIF Titular
                  </label>
                  <input
                    type="text"
                    value={pmCedulaRif}
                    onChange={(e) => setPmCedulaRif(e.target.value)}
                    placeholder="V-18456789"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tasa BCV USD (Bs.)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={tasaBcv}
                    onChange={(e) => setTasaBcv(e.target.value)}
                    placeholder="Ej: 45.50"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tasa Euro BCV (Bs.)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={tasaEuro}
                    onChange={(e) => setTasaEuro(e.target.value)}
                    placeholder="Ej: 49.20"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Correo Zelle (opcional)
                  </label>
                  <input
                    type="email"
                    value={pmZelleEmail}
                    onChange={(e) => setPmZelleEmail(e.target.value)}
                    placeholder="dojo@gmail.com"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alias CBU / CVU
                </label>
                <input
                  type="text"
                  value={aliasCbu}
                  onChange={(e) => setAliasCbu(e.target.value)}
                  placeholder="MI.DOJO.MP"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm uppercase focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  CBU / CVU (22 dígitos)
                </label>
                <input
                  type="text"
                  value={cbuCvu}
                  onChange={(e) => setCbuCvu(e.target.value)}
                  placeholder="00000031000..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={actualizarCuotasPendientes}
              onChange={(e) => setActualizarCuotasPendientes(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Actualizar también el monto de las cuotas pendientes del mes actual a{' '}
            <strong>{formatCurrency(cuotaMensualBase || 0, moneda, pais)}</strong>
          </label>

          <button
            type="submit"
            disabled={guardando}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Guardar datos de cobro
          </button>
        </form>
      )}

      {/* ===================================================================
          SUB-TAB 2: CONEXIÓN DE CORREO BANCARIO PROPIO (IMAP 100% GRATIS)
          =================================================================== */}
      {subTab === 'CORREO' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          <form
            onSubmit={guardarImap}
            className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Conectá tu correo donde llegan los pagos
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  100% gratis. TatamiPay lee solo correos de bancos y marca al alumno como Solvente.
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  buzonActivo
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {buzonActivo ? '🟢 Conectado' : '🟡 Sin conectar'}
              </span>
            </div>

            {/* Presets de proveedor */}
            <div className="flex flex-wrap gap-2">
              {PRESETS_IMAP.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    if (p.host) setImapHost(p.host);
                    setImapPort(String(p.port));
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    imapHost === p.host
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Servidor IMAP
                </label>
                <input
                  type="text"
                  value={imapHost}
                  onChange={(e) => setImapHost(e.target.value)}
                  placeholder="imap.gmail.com"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Puerto</label>
                <input
                  type="number"
                  value={imapPort}
                  onChange={(e) => setImapPort(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tu correo electrónico (donde te avisa tu banco)
              </label>
              <input
                type="email"
                required
                value={imapUser}
                onChange={(e) => setImapUser(e.target.value)}
                placeholder="tudojo@gmail.com"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contraseña de Aplicación (App Password de 16 caracteres)
              </label>
              <div className="relative">
                <input
                  type={mostrarPassImap ? 'text' : 'password'}
                  value={imapPassword}
                  onChange={(e) => setImapPassword(e.target.value)}
                  placeholder={
                    imapPropioConectado
                      ? '•••••••••••• (guardada cifrada — dejá vacío para mantenerla)'
                      : 'xxxx xxxx xxxx xxxx'
                  }
                  className="w-full rounded-xl border border-slate-200 pl-3.5 pr-10 py-2.5 text-sm font-mono focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setMostrarPassImap((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {mostrarPassImap ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                Se guarda cifrada (AES-256). Nunca uses tu contraseña personal de Gmail, solo la
                Contraseña de Aplicación.
              </p>
            </div>

            {resultadoPruebaImap && (
              <div
                className={`rounded-xl border p-3 text-xs font-medium ${
                  resultadoPruebaImap.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {resultadoPruebaImap.mensaje}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleProbarImap}
                disabled={probandoImap}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {probandoImap ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plug className="h-3.5 w-3.5 text-emerald-600" />
                )}
                Probar conexión
              </button>

              <button
                type="submit"
                disabled={guardando}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {guardando ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Guardar y activar lectura automática
              </button>

              {imapPropioConectado && (
                <button
                  type="button"
                  onClick={desconectarImap}
                  disabled={guardando}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Desconectar
                </button>
              )}
            </div>
          </form>

          {/* Guía rápida de 3 pasos para Gmail gratis */}
          <div className="lg:col-span-2 rounded-2xl bg-slate-900 text-slate-100 p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-bold text-white">
              ¿Cómo sacar tu Contraseña de Aplicación en Gmail? (2 minutos, gratis)
            </h3>
            <ol className="space-y-3 text-xs text-slate-300">
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950 font-bold text-[11px]">
                  1
                </span>
                <span>
                  Entrá a tu cuenta de Google en{' '}
                  <strong className="text-white">myaccount.google.com/security</strong> y activá la{' '}
                  <strong className="text-white">Verificación en 2 pasos</strong>.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950 font-bold text-[11px]">
                  2
                </span>
                <span>
                  En el buscador superior de Google Account escribí{' '}
                  <strong className="text-white">“Contraseñas de aplicaciones”</strong> y creá una
                  con el nombre <strong className="text-emerald-300">TatamiPay</strong>.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950 font-bold text-[11px]">
                  3
                </span>
                <span>
                  Copiá los 16 caracteres que te muestra Google, pegalos aquí, tocá{' '}
                  <strong className="text-white">Probar conexión</strong> y guardá. ¡Listo!
                </span>
              </li>
            </ol>

            {estadoAutomatizacion?.tipoConexion === 'BUZON_MAESTRO' && !imapPropioConectado && (
              <div className="rounded-xl bg-slate-800 border border-slate-700 p-3 text-[11px] text-slate-300">
                Actualmente estás usando el buzón general del servidor (
                <span className="text-emerald-300 font-mono">
                  {estadoAutomatizacion.correoMaestro}
                </span>
                ). Si preferís, podés conectar tu propio Gmail arriba sin configurar reenvíos.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================
          SUB-TAB 3: WHATSAPP DEL DOJO (100% GRATIS CON WA.ME)
          =================================================================== */}
      {subTab === 'WHATSAPP' && (
        <form
          onSubmit={guardarWhatsapp}
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4 max-w-2xl"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Tu número de WhatsApp</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                100% gratis, sin APIs pagas ni cuentas bloqueadas. Funciona directo con tu WhatsApp
                o WhatsApp Business.
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                whatsappConectado
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {whatsappConectado ? '🟢 Conectado' : '🟡 Sin configurar'}
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Número con código de país ({pais === 'VE' ? '+58' : '+54 9'})
            </label>
            <input
              type="text"
              value={telefonoWhatsapp}
              onChange={(e) => setTelefonoWhatsapp(e.target.value)}
              placeholder={pais === 'VE' ? '+58 414 1234567' : '+54 9 11 1234-5678'}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-2 text-xs text-emerald-900">
            <p className="font-bold flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ¿Qué hace este número automáticamente?
            </p>
            <ul className="list-disc pl-5 space-y-1 text-emerald-800">
              <li>
                Cuando un alumno sube su pago en tu link, le aparece un botón para avisarte por
                WhatsApp en 1 clic con su referencia y monto.
              </li>
              <li>
                En tu panel de <strong>Solvencia</strong>, cada alumno insolvente tiene un botón{' '}
                <strong>Cobrar</strong> que abre tu WhatsApp con el mensaje de recordatorio y tu
                link de pago listos para enviar.
              </li>
            </ul>
          </div>

          <button
            type="submit"
            disabled={guardando}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Guardar WhatsApp
          </button>
        </form>
      )}
    </div>
  );
}
