import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Ban,
  Building2,
  CheckCircle2,
  Copy,
  Edit3,
  Globe,
  KeyRound,
  Loader2,
  Mail,
  MessageCircle,
  Plus,
  Power,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import api from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatCurrency, formatearFechaAR } from '../utils/formatters.js';
import {
  REGIONAL_CONFIG,
  formatearResumenPagoMovil,
  getRegionalConfig,
  parseDatosPagoMovil,
  serializeDatosPagoMovil,
} from '../utils/regionalConfig.js';
import AppTopBar from '../components/AppTopBar.jsx';

function slugifyNombre(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function SuperAdminPage() {
  const { showToast } = useToast();

  const [datosRed, setDatosRed] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [procesandoId, setProcesandoId] = useState(null);

  // Modal Dar de Alta Nuevo Dojo (Creación rápida en 3 campos)
  const [modalAltaAbierto, setModalAltaAbierto] = useState(false);
  const [guardandoAlta, setGuardandoAlta] = useState(false);
  const [resultadoAlta, setResultadoAlta] = useState(null);
  const [formAlta, setFormAlta] = useState({
    pais: 'VE',
    adminEmail: '',
    adminPassword: '',
  });

  // Modal Editar Dojo Existente
  const [dojoEnEdicion, setDojoEnEdicion] = useState(null);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [formEdicion, setFormEdicion] = useState({
    pais: 'VE',
    moneda: 'USD',
    tasaBcv: '',
    tasaEuro: '',
    nombre: '',
    emailReceptor: '',
    telefonoWhatsapp: '',
    cuotaMensualBase: '30',
    diaVencimientoDefault: '10',
    bancoPrincipal: REGIONAL_CONFIG.VE.bancos[1],
    pmTelefono: '',
    pmCedulaRif: '',
    aliasCbu: '',
    cbuCvu: '',
  });

  // Modal Restablecer Contraseña Admin de Dojo
  const [dojoResetClave, setDojoResetClave] = useState(null);
  const [passwordTemporalInput, setPasswordTemporalInput] = useState('');
  const [reseteandoClave, setReseteandoClave] = useState(false);
  const [resultadoResetClave, setResultadoResetClave] = useState(null);

  const abrirModalResetClave = (dojo) => {
    setDojoResetClave(dojo);
    setPasswordTemporalInput('');
    setResultadoResetClave(null);
  };

  const handleResetPasswordDojo = async (e) => {
    e.preventDefault();
    if (!dojoResetClave) return;
    if (passwordTemporalInput.trim() && passwordTemporalInput.trim().length < 8) {
      showToast({
        type: 'warning',
        title: 'Clave muy corta',
        message: 'La contraseña temporal debe tener al menos 8 caracteres (o dejala vacía para generar una automática).',
      });
      return;
    }

    setReseteandoClave(true);
    try {
      const res = await api.superadminResetPasswordDojo(
        dojoResetClave.id,
        passwordTemporalInput.trim()
      );
      setResultadoResetClave(res);
      showToast({
        type: 'success',
        title: 'Contraseña restablecida',
        message: res.mensaje,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo restablecer la clave',
        message: err.message,
      });
    } finally {
      setReseteandoClave(false);
    }
  };

  const copiarPasswordTemporal = async (texto) => {
    try {
      await navigator.clipboard.writeText(texto);
      showToast({
        type: 'success',
        title: 'Clave temporal copiada',
        message: 'Envíasela al dueño del dojo para que ingrese y la cambie.',
      });
    } catch {
      showToast({ type: 'error', title: 'No se pudo copiar al portapapeles' });
    }
  };

  const cargarDojosRed = useCallback(
    async ({ silencioso = false } = {}) => {
      if (!silencioso) setCargando(true);
      try {
        const res = await api.superadminListarDojos();
        setDatosRed(res);
      } catch (err) {
        showToast({
          type: 'error',
          title: 'Error al cargar la red de dojos',
          description: err.message,
        });
      } finally {
        setCargando(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    cargarDojosRed();
  }, [cargarDojosRed]);

  const handleToggleEstado = async (dojo) => {
    const nuevoEstado = !dojo.activo;
    const accionTexto = nuevoEstado ? 'reactivar' : 'suspender';
    if (
      !window.confirm(
        `¿Confirmás que deseás ${accionTexto} la suscripción comercial de "${dojo.nombre}"?`
      )
    ) {
      return;
    }

    setProcesandoId(dojo.id);
    try {
      await api.superadminCambiarEstadoDojo(dojo.id, nuevoEstado);
      showToast({
        type: nuevoEstado ? 'success' : 'warning',
        title: nuevoEstado ? 'Suscripción reactivada' : 'Suscripción suspendida',
        description: `${dojo.nombre} ahora figura como ${nuevoEstado ? 'Activo' : 'Suspendido'}.`,
      });
      await cargarDojosRed({ silencioso: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo cambiar el estado del dojo',
        description: err.message,
      });
    } finally {
      setProcesandoId(null);
    }
  };

  const generarPasswordAleatoria = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    let sufijo = '';
    for (let i = 0; i < 6; i += 1) {
      sufijo += chars[Math.floor(Math.random() * chars.length)];
    }
    return `Tatami${sufijo}!`;
  };

  const abrirModalAlta = () => {
    setResultadoAlta(null);
    setFormAlta({
      pais: 'VE',
      adminEmail: '',
      adminPassword: generarPasswordAleatoria(),
    });
    setModalAltaAbierto(true);
  };

  const construirMensajeWhatsappAcceso = (res) => {
    const reg = getRegionalConfig(res.dojo?.pais || 'VE');
    return [
      `¡Hola! 🥋 Ya está lista tu cuenta de *TatamiPay* (${reg.bandera} ${reg.nombre}).`,
      '',
      `🔗 *Ingresa aquí:* https://tatami-pay.vercel.app/login`,
      `📧 *Correo:* ${res.administrador.email}`,
      `🔑 *Contraseña temporal:* ${res.passwordTemporal}`,
      '',
      'Al iniciar sesión te guiará un asistente rápido de 2 minutos para poner el nombre de tu dojo, tus datos de cobro y conectar tu Gmail.',
      'Luego podrás cambiar tu contraseña desde *Ajustes → Mi cuenta*.',
    ].join('\n');
  };

  const copiarAccesoWhatsapp = async (res) => {
    const texto = construirMensajeWhatsappAcceso(res);
    try {
      await navigator.clipboard.writeText(texto);
      showToast({
        type: 'success',
        title: 'Mensaje copiado para WhatsApp',
        description: 'Pégalo directamente en el chat del dueño del dojo.',
      });
    } catch {
      showToast({ type: 'error', title: 'No se pudo copiar al portapapeles' });
    }
  };

  const handleCrearNuevoDojo = async (e) => {
    e.preventDefault();
    setGuardandoAlta(true);
    try {
      const res = await api.superadminCrearDojo({
        pais: formAlta.pais,
        adminEmail: formAlta.adminEmail.trim().toLowerCase(),
        adminPassword: formAlta.adminPassword,
      });

      setResultadoAlta({
        ...res,
        passwordTemporal: res.passwordTemporal || formAlta.adminPassword,
      });

      showToast({
        type: 'success',
        title: 'Cuenta creada en modo borrador',
        description: 'Copia el mensaje de acceso para enviárselo por WhatsApp al dueño.',
      });

      await cargarDojosRed({ silencioso: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo crear la cuenta',
        description: err.message,
      });
    } finally {
      setGuardandoAlta(false);
    }
  };

  const abrirModalEdicion = (dojo) => {
    const p = dojo.pais === 'AR' ? 'AR' : 'VE';
    const reg = getRegionalConfig(p);
    const pm = parseDatosPagoMovil(dojo.datosPagoMovil, dojo.bancoPrincipal || reg.bancos[0]);
    setDojoEnEdicion(dojo);
    setFormEdicion({
      pais: p,
      moneda: dojo.moneda || reg.monedaDefault,
      tasaBcv: dojo.tasaBcv ? String(dojo.tasaBcv) : '',
      tasaEuro: dojo.tasaEuro ? String(dojo.tasaEuro) : '',
      nombre: dojo.nombre || '',
      emailReceptor: dojo.emailReceptor || '',
      telefonoWhatsapp: dojo.telefonoWhatsapp || '',
      cuotaMensualBase: String(dojo.cuotaMensualBase ?? (p === 'AR' ? '35000' : '30')),
      diaVencimientoDefault: String(dojo.diaVencimientoDefault ?? '10'),
      bancoPrincipal: (p === 'VE' ? pm.banco : dojo.bancoPrincipal) || reg.bancos[0],
      pmTelefono: pm.telefono || '',
      pmCedulaRif: pm.cedulaRif || '',
      aliasCbu: dojo.aliasCbu || '',
      cbuCvu: dojo.cbuCvu || '',
    });
  };

  const handleGuardarEdicionDojo = async (e) => {
    e.preventDefault();
    if (!dojoEnEdicion) return;

    const esVe = formEdicion.pais === 'VE';
    const reg = getRegionalConfig(formEdicion.pais);
    const pmAnterior = parseDatosPagoMovil(dojoEnEdicion.datosPagoMovil, formEdicion.bancoPrincipal);
    const datosPagoMovil = esVe
      ? serializeDatosPagoMovil({
          ...pmAnterior,
          banco: formEdicion.bancoPrincipal,
          telefono: formEdicion.pmTelefono,
          cedulaRif: formEdicion.pmCedulaRif,
        })
      : null;

    const resumenPm = esVe ? formatearResumenPagoMovil(datosPagoMovil) : '';
    const aliasFinal = esVe
      ? resumenPm || formEdicion.aliasCbu.trim() || 'Pago Móvil / Transferencia'
      : formEdicion.aliasCbu.trim().toUpperCase();

    setGuardandoEdicion(true);
    try {
      await api.superadminEditarDojo(dojoEnEdicion.id, {
        pais: formEdicion.pais,
        moneda: formEdicion.moneda,
        tasaBcv: esVe && formEdicion.tasaBcv !== '' ? Number(formEdicion.tasaBcv) : null,
        tasaEuro: esVe && formEdicion.tasaEuro !== '' ? Number(formEdicion.tasaEuro) : null,
        datosPagoMovil,
        identificadorFiscalLabel: reg.identificadorFiscalLabel,
        datosTransferenciaLabel: reg.datosTransferenciaLabel,
        nombre: formEdicion.nombre.trim(),
        emailReceptor: formEdicion.emailReceptor.trim().toLowerCase(),
        telefonoWhatsapp: formEdicion.telefonoWhatsapp.trim()
          ? formEdicion.telefonoWhatsapp.trim()
          : null,
        cuotaMensualBase: Number(formEdicion.cuotaMensualBase),
        diaVencimientoDefault: Number.parseInt(formEdicion.diaVencimientoDefault, 10) || 10,
        bancoPrincipal: formEdicion.bancoPrincipal,
        aliasCbu: aliasFinal,
        cbuCvu: formEdicion.cbuCvu.trim(),
      });

      showToast({
        type: 'success',
        title: 'Academia actualizada',
        description: `Se guardaron los cambios para ${formEdicion.nombre} (${reg.bandera} ${reg.nombre}).`,
      });

      setDojoEnEdicion(null);
      await cargarDojosRed({ silencioso: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo editar el dojo',
        description: err.message,
      });
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const kpis = datosRed?.kpisGlobales || {};
  const dojos = datosRed?.dojos || [];

  const dojosFiltrados = dojos.filter((d) => {
    if (!busqueda.trim()) return true;
    const q = busqueda.toLowerCase();
    return (
      d.nombre.toLowerCase().includes(q) ||
      d.slug.toLowerCase().includes(q) ||
      d.aliasCbu.toLowerCase().includes(q) ||
      (d.emailReceptor || '').toLowerCase().includes(q) ||
      (d.adminPrincipal?.email || '').toLowerCase().includes(q)
    );
  });

  const regAlta = getRegionalConfig(formAlta.pais);
  const regEdicion = getRegionalConfig(formEdicion.pais);

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <AppTopBar />

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-4 py-6 sm:px-6 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-bold text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Uso Exclusivo · SuperAdmin TatamiPay</span>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
              Consola Central de Academias (🇻🇪 Venezuela · 🇦🇷 Argentina)
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              Creá nuevas academias clientes eligiendo su modalidad regional (Venezuela o
              Argentina), entregales su link de pago (<code className="font-mono text-xs">/pagar/:slug</code>) y administrá sus suscripciones.
            </p>
          </div>

          <div>
            <button
              type="button"
              onClick={abrirModalAlta}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              <span>Dar de Alta Nuevo Dojo</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6">
        {cargando ? (
          <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
            <p className="text-sm font-medium">Cargando consola SuperAdmin...</p>
          </div>
        ) : (
          <>
            {/* KPIs Globales */}
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Dojos Activos
                  </span>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Globe className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <p className="text-3xl font-extrabold text-slate-900">
                    {kpis.totalDojosActivos ?? 0}
                  </p>
                  <span className="text-xs font-medium text-slate-500">
                    de {kpis.totalDojosRegistrados ?? 0} creados
                  </span>
                </div>
                <p className="mt-2 text-xs text-emerald-700">
                  Academias operando en Venezuela y Argentina
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Total Alumnos en la Red
                  </span>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
                    <Users className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-3xl font-extrabold text-slate-900">
                  {kpis.totalAlumnosRed ?? 0}
                </p>
                <p className="mt-2 text-xs text-slate-500">Atletas activos gestionados</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Academias Suspendidas
                  </span>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <TrendingUp className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
                  {kpis.totalDojosSuspendidos ?? 0}
                </p>
                <p className="mt-2 text-xs text-slate-500">Control de suscripciones mensuales</p>
              </div>
            </div>

            {dojos.length === 0 ? (
              <div className="rounded-3xl border-2 border-dashed border-slate-300 bg-white p-12 text-center shadow-sm">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <Building2 className="h-7 w-7" />
                </div>
                <h2 className="mt-4 text-lg font-extrabold text-slate-900">
                  Base de datos limpia: 0 dojos registrados
                </h2>
                <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600">
                  Creá tu primer dojo cliente eligiendo modalidad <strong>🇻🇪 Venezuela</strong>{' '}
                  (Pago Móvil, 20 Bancos, Tasas BCV USD/EUR) o <strong>🇦🇷 Argentina</strong>{' '}
                  (Alias/CBU, Mercado Pago, Galicia, ARS).
                </p>
                <button
                  type="button"
                  onClick={abrirModalAlta}
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>Crear mi primer Dojo ahora</span>
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="relative w-full max-w-md">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                      placeholder="Buscar academia por nombre, slug, correo receptor o admin..."
                      className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2 pl-10 pr-3.5 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                  <span className="text-xs font-semibold text-slate-500">
                    Mostrando {dojosFiltrados.length} academia(s)
                  </span>
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                      <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-5 py-3.5">Dojo & Modalidad</th>
                          <th className="px-5 py-3.5">Correo Receptor & WhatsApp</th>
                          <th className="px-5 py-3.5">Banco & Datos de Cobro</th>
                          <th className="px-5 py-3.5 text-center">Alumnos</th>
                          <th className="px-5 py-3.5 text-right">Cuota & Conciliado</th>
                          <th className="px-5 py-3.5">Suscripción</th>
                          <th className="px-5 py-3.5 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {dojosFiltrados.map((dojo) => {
                          const regDojo = getRegionalConfig(dojo.pais);
                          return (
                            <tr key={dojo.id} className="transition hover:bg-slate-50/80">
                              <td className="px-5 py-4">
                                <div className="flex items-center gap-2">
                                  <p className="font-bold text-slate-900">{dojo.nombre}</p>
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                                    {regDojo.bandera} {dojo.pais} · {dojo.moneda}
                                  </span>
                                </div>
                                <p className="mt-0.5 font-mono text-xs text-emerald-700">
                                  Link alumnos: /pagar/{dojo.slug}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-500">
                                  Admin: {dojo.adminPrincipal?.email || 'Sin admin'} · Alta{' '}
                                  {formatearFechaAR(dojo.createdAt, { incluirHora: false })}
                                </p>
                              </td>

                              <td className="px-5 py-4">
                                <p className="flex items-center gap-1.5 font-mono text-xs font-medium text-slate-800">
                                  <Mail className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                  <span className="truncate">{dojo.emailReceptor}</span>
                                </p>
                                {dojo.telefonoWhatsapp ? (
                                  <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                                    <MessageCircle className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                    <span>{dojo.telefonoWhatsapp}</span>
                                  </p>
                                ) : (
                                  <p className="mt-1 flex items-center gap-1.5 text-xs text-amber-700">
                                    <MessageCircle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                                    <span>WhatsApp sin configurar</span>
                                  </p>
                                )}
                              </td>

                              <td className="px-5 py-4">
                                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                                  {dojo.bancoPrincipal}
                                </p>
                                <p className="mt-0.5 max-w-xs truncate font-mono text-xs text-emerald-700">
                                  {dojo.aliasCbu}
                                </p>
                              </td>

                              <td className="whitespace-nowrap px-5 py-4 text-center">
                                <span className="inline-flex items-center justify-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-800">
                                  {dojo.cantidadAlumnos}
                                </span>
                              </td>

                              <td className="whitespace-nowrap px-5 py-4 text-right">
                                <p className="font-bold text-slate-900">
                                  {formatCurrency(
                                    dojo.cuotaMensualBase,
                                    dojo.moneda,
                                    dojo.pais
                                  )}
                                  /mes
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  Conciliado:{' '}
                                  {formatCurrency(
                                    dojo.volumenConciliadoARS,
                                    dojo.moneda,
                                    dojo.pais
                                  )}
                                </p>
                              </td>

                              <td className="whitespace-nowrap px-5 py-4">
                                {dojo.activo ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/25">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Activo
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/25">
                                    <Ban className="h-3.5 w-3.5" />
                                    Suspendido
                                  </span>
                                )}
                              </td>

                              <td className="whitespace-nowrap px-5 py-4 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => abrirModalEdicion(dojo)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                                  >
                                    <Edit3 className="h-3.5 w-3.5 text-slate-500" />
                                    <span>Editar</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => abrirModalResetClave(dojo)}
                                    title="Asignar contraseña temporal al admin del dojo"
                                    className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                                  >
                                    <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                                    <span>Restablecer clave</span>
                                  </button>

                                  <Link
                                    to={`/admin/${dojo.slug}`}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 transition hover:border-emerald-500 hover:text-emerald-700"
                                  >
                                    <span>Entrar</span>
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                  </Link>

                                  <button
                                    type="button"
                                    disabled={procesandoId === dojo.id}
                                    onClick={() => handleToggleEstado(dojo)}
                                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                                      dojo.activo
                                        ? 'border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100'
                                        : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    }`}
                                  >
                                    <Power className="h-3.5 w-3.5" />
                                    <span>{dojo.activo ? 'Suspender' : 'Reactivar'}</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </main>

      {/* =================================================================== */}
      {/* MODAL EDITAR DOJO EXISTENTE (VE / AR)                               */}
      {/* =================================================================== */}
      {dojoEnEdicion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fade-in">
          <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 bg-[#0F172A] px-6 py-4 text-white">
              <div>
                <h2 className="text-base font-bold text-white">
                  Editar Dojo: {dojoEnEdicion.nombre}
                </h2>
                <p className="text-xs text-slate-400">/{dojoEnEdicion.slug}</p>
              </div>
              <button
                type="button"
                onClick={() => setDojoEnEdicion(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleGuardarEdicionDojo}
              className="flex-1 space-y-4 overflow-y-auto p-6"
            >
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Modalidad Regional *
                  </label>
                  <select
                    value={formEdicion.pais}
                    onChange={(e) => {
                      const nuevoPais = e.target.value;
                      const r = getRegionalConfig(nuevoPais);
                      setFormEdicion((p) => ({
                        ...p,
                        pais: nuevoPais,
                        moneda: r.monedaDefault,
                        bancoPrincipal: r.bancos[0],
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  >
                    <option value="VE">🇻🇪 Venezuela (VE)</option>
                    <option value="AR">🇦🇷 Argentina (AR)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Moneda de Cobro *
                  </label>
                  <select
                    value={formEdicion.moneda}
                    onChange={(e) => setFormEdicion((p) => ({ ...p, moneda: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  >
                    {regEdicion.monedas.map((m) => (
                      <option key={m.codigo} value={m.codigo}>
                        {m.etiqueta}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nombre del Dojo *
                  </label>
                  <input
                    type="text"
                    required
                    value={formEdicion.nombre}
                    onChange={(e) => setFormEdicion((p) => ({ ...p, nombre: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Cuota Mensual ({formEdicion.moneda}) *
                  </label>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    value={formEdicion.cuotaMensualBase}
                    onChange={(e) =>
                      setFormEdicion((p) => ({ ...p, cuotaMensualBase: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Banco Receptor *
                  </label>
                  <select
                    value={formEdicion.bancoPrincipal}
                    onChange={(e) =>
                      setFormEdicion((p) => ({ ...p, bancoPrincipal: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  >
                    {regEdicion.bancos.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                {formEdicion.pais === 'VE' ? (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Teléfono Pago Móvil
                      </label>
                      <input
                        type="text"
                        value={formEdicion.pmTelefono}
                        onChange={(e) =>
                          setFormEdicion((p) => ({ ...p, pmTelefono: e.target.value }))
                        }
                        placeholder="0414-1234567"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Cédula / RIF Titular
                      </label>
                      <input
                        type="text"
                        value={formEdicion.pmCedulaRif}
                        onChange={(e) =>
                          setFormEdicion((p) => ({
                            ...p,
                            pmCedulaRif: e.target.value.toUpperCase(),
                          }))
                        }
                        placeholder="V-12345678"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm uppercase text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Tasa BCV USD (Bs.)
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        value={formEdicion.tasaBcv}
                        onChange={(e) =>
                          setFormEdicion((p) => ({ ...p, tasaBcv: e.target.value }))
                        }
                        placeholder="Ej: 68.50"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Tasa Euro BCV (Bs.)
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        value={formEdicion.tasaEuro}
                        onChange={(e) =>
                          setFormEdicion((p) => ({ ...p, tasaEuro: e.target.value }))
                        }
                        placeholder="Ej: 74.20"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                  </>
                ) : (
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Alias CBU / CVU *
                    </label>
                    <input
                      type="text"
                      required
                      value={formEdicion.aliasCbu}
                      onChange={(e) =>
                        setFormEdicion((p) => ({ ...p, aliasCbu: e.target.value.toUpperCase() }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm uppercase text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Correo Receptor de Notificaciones Bancarias *
                  </label>
                  <input
                    type="email"
                    required
                    value={formEdicion.emailReceptor}
                    onChange={(e) =>
                      setFormEdicion((p) => ({ ...p, emailReceptor: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Número de WhatsApp del Dojo
                  </label>
                  <input
                    type="text"
                    value={formEdicion.telefonoWhatsapp}
                    onChange={(e) =>
                      setFormEdicion((p) => ({ ...p, telefonoWhatsapp: e.target.value }))
                    }
                    placeholder={regEdicion.placeholderTelefono}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setDojoEnEdicion(null)}
                  disabled={guardandoEdicion}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoEdicion}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {guardandoEdicion ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>Guardar Cambios</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL CREACIÓN RÁPIDA DE DOJO (3 CAMPOS + TARJETA WHATSAPP)         */}
      {/* =================================================================== */}
      {modalAltaAbierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 bg-[#0F172A] px-6 py-4 text-white">
              <div>
                <h2 className="text-base font-bold text-white">
                  {resultadoAlta ? '¡Acceso creado con éxito!' : 'Alta rápida de cliente'}
                </h2>
                <p className="text-xs text-slate-400">
                  {resultadoAlta
                    ? 'Envía estas credenciales por WhatsApp al dueño del dojo'
                    : 'Solo 3 datos: el dueño completará su dojo al primer ingreso'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalAltaAbierto(false);
                  setResultadoAlta(null);
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {resultadoAlta ? (
              <div className="space-y-4 p-6">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2.5 text-xs">
                  <div className="flex items-center gap-2 font-extrabold text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>Dojo creado en modo borrador (onboarding pendiente)</span>
                  </div>
                  <div className="space-y-1.5 rounded-xl bg-white p-3 border border-emerald-100 text-slate-700">
                    <p>
                      <span className="font-semibold text-slate-500">Login:</span>{' '}
                      <span className="font-mono font-bold text-slate-900">
                        https://tatami-pay.vercel.app/login
                      </span>
                    </p>
                    <p>
                      <span className="font-semibold text-slate-500">País:</span>{' '}
                      <strong>
                        {resultadoAlta.dojo?.pais === 'AR' ? '🇦🇷 Argentina' : '🇻🇪 Venezuela'}
                      </strong>
                    </p>
                    <p>
                      <span className="font-semibold text-slate-500">Correo:</span>{' '}
                      <span className="font-mono font-bold text-slate-900">
                        {resultadoAlta.administrador?.email}
                      </span>
                    </p>
                    <p>
                      <span className="font-semibold text-slate-500">Contraseña temporal:</span>{' '}
                      <span className="font-mono font-bold text-emerald-700">
                        {resultadoAlta.passwordTemporal}
                      </span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => copiarAccesoWhatsapp(resultadoAlta)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Copiar acceso para WhatsApp</span>
                </button>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setModalAltaAbierto(false);
                      setResultadoAlta(null);
                    }}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCrearNuevoDojo} className="space-y-4 p-6">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    1. País de la academia *
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { code: 'VE', label: '🇻🇪 Venezuela', sub: 'Pago Móvil · BCV' },
                      { code: 'AR', label: '🇦🇷 Argentina', sub: 'Alias / CBU · ARS' },
                    ].map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => setFormAlta((p) => ({ ...p, pais: opt.code }))}
                        className={`rounded-xl border p-3 text-left transition ${
                          formAlta.pais === opt.code
                            ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-sm font-extrabold text-slate-900">{opt.label}</p>
                        <p className="text-[11px] text-slate-500">{opt.sub}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    2. Correo electrónico del dueño *
                  </label>
                  <input
                    type="email"
                    required
                    value={formAlta.adminEmail}
                    onChange={(e) => setFormAlta((p) => ({ ...p, adminEmail: e.target.value }))}
                    placeholder="dueno@academia.com"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700">
                      3. Contraseña temporal *
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setFormAlta((p) => ({ ...p, adminPassword: generarPasswordAleatoria() }))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Generar aleatoria</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={formAlta.adminPassword}
                    onChange={(e) => setFormAlta((p) => ({ ...p, adminPassword: e.target.value }))}
                    placeholder="Ej: Tatami9X4k!"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setModalAltaAbierto(false)}
                    disabled={guardandoAlta}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardandoAlta}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {guardandoAlta && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Crear cuenta</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL RESTABLECER CONTRASEÑA ADMIN DOJO                             */}
      {/* =================================================================== */}
      {dojoResetClave && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 bg-[#0F172A] px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <KeyRound className="h-5 w-5 text-amber-400" />
                <div>
                  <h2 className="text-sm font-bold text-white">Restablecer clave</h2>
                  <p className="text-xs text-slate-400">
                    {dojoResetClave.nombre} ({dojoResetClave.adminPrincipal?.email || 'Sin admin'})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDojoResetClave(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {resultadoResetClave ? (
              <div className="p-5 space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
                  <p className="text-xs font-bold text-emerald-800">
                    Nueva clave temporal asignada
                  </p>
                  <p className="text-xs text-slate-600">
                    Usuario: <strong>{resultadoResetClave.adminEmail}</strong>
                  </p>
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-white px-3 py-2">
                    <code className="font-mono text-sm font-bold text-slate-900">
                      {resultadoResetClave.passwordTemporal}
                    </code>
                    <button
                      type="button"
                      onClick={() =>
                        copiarPasswordTemporal(resultadoResetClave.passwordTemporal)
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copiar</span>
                    </button>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setDojoResetClave(null)}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleResetPasswordDojo} className="p-5 space-y-4">
                <p className="text-xs leading-relaxed text-slate-600">
                  Asigna una contraseña temporal para el administrador principal de{' '}
                  <strong>{dojoResetClave.nombre}</strong>. Si la dejas vacía, el sistema generará
                  una clave segura automáticamente.
                </p>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Contraseña temporal <span className="font-normal text-slate-400">(opcional, mín. 8 caracteres)</span>
                  </label>
                  <input
                    type="text"
                    value={passwordTemporalInput}
                    onChange={(e) => setPasswordTemporalInput(e.target.value)}
                    placeholder="Dejar vacío para generar automáticamente"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDojoResetClave(null)}
                    disabled={reseteandoClave}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={reseteandoClave}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                  >
                    {reseteandoClave && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Restablecer clave</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
