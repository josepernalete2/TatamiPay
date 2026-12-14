import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  Loader2,
  MessageCircle,
  RefreshCw,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import api from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import {
  formatCurrency,
  formatearDocumento,
  formatearFechaAR,
  formatearPeriodo,
  obtenerPresetPais,
} from '../utils/formatters.js';
import {
  construirRecordatorioWhatsApp,
  descargarReporteCuotasCSV,
} from '../utils/exportCsv.js';
import { calcularEquivalenciaBolivares } from '../utils/regionalConfig.js';
import DojoLayout from '../layouts/DojoLayout.jsx';
import SimularCorreoModal from '../components/admin/SimularCorreoModal.jsx';
import DetalleCuotaModal from '../components/admin/DetalleCuotaModal.jsx';
import AlumnoFormModal from '../components/admin/AlumnoFormModal.jsx';
import MovimientosTab from '../components/admin/MovimientosTab.jsx';
import AlumnosCrudTab from '../components/admin/AlumnosCrudTab.jsx';
import ConfiguracionDojoTab from '../components/admin/ConfiguracionDojoTab.jsx';

function obtenerBadgeSolvencia(estado) {
  switch (estado) {
    case 'PAGADA':
      return {
        label: 'Solvente',
        dot: 'bg-emerald-500',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'VENCIDA':
      return {
        label: 'Insolvente',
        dot: 'bg-rose-500',
        classes: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    case 'EN_REVISION':
      return {
        label: 'Por verificar',
        dot: 'bg-amber-500',
        classes: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'PENDIENTE':
      return {
        label: 'Pendiente',
        dot: 'bg-slate-400',
        classes: 'bg-slate-100 text-slate-700 border-slate-200',
      };
    default:
      return {
        label: 'Sin cuota',
        dot: 'bg-slate-300',
        classes: 'bg-slate-50 text-slate-500 border-slate-200',
      };
  }
}

export default function AdminDojoPage() {
  const { slugDojo = 'mi-dojo' } = useParams();
  const { showToast } = useToast();

  const [seccionActiva, setSeccionActiva] = useState('SOLVENCIA');
  const [ajustesSubTab, setAjustesSubTab] = useState('COBRO');
  const [dashboard, setDashboard] = useState(null);
  const [datosMovimientos, setDatosMovimientos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(null);

  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const [busqueda, setBusqueda] = useState('');

  const [modalSimuladorAbierto, setModalSimuladorAbierto] = useState(false);
  const [alumnoDetalleSeleccionado, setAlumnoDetalleSeleccionado] = useState(null);
  const [modalAlumnoAbierto, setModalAlumnoAbierto] = useState(false);
  const [alumnoEnEdicion, setAlumnoEnEdicion] = useState(null);
  const [procesandoAccionId, setProcesandoAccionId] = useState(null);
  const [conciliandoManual, setConciliandoManual] = useState(false);
  const [sincronizandoCuotas, setSincronizandoCuotas] = useState(false);

  const cargarTodo = useCallback(
    async ({ silencioso = false } = {}) => {
      if (!silencioso) setCargando(true);
      setErrorCarga(null);
      try {
        const [dashRes, movRes] = await Promise.all([
          api.obtenerDashboard(slugDojo),
          api.obtenerMovimientos(slugDojo),
        ]);
        setDashboard(dashRes);
        setDatosMovimientos(movRes);
      } catch (err) {
        setErrorCarga(err.message);
      } finally {
        setCargando(false);
      }
    },
    [slugDojo]
  );

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);

  const dojo = dashboard?.dojo;
  const resumen = dashboard?.resumen;
  const periodo = dashboard?.periodo;
  const estadoAutomatizacion = dashboard?.estadoAutomatizacion;

  const moneda = dojo?.moneda || 'USD';
  const pais = dojo?.pais || 'VE';
  const preset = obtenerPresetPais(pais);
  const docLabel = dojo?.identificadorFiscalLabel || preset.identificadorFiscalLabel;
  const fmtMonto = (val) => formatCurrency(val, moneda, pais);

  const buzonActivo = Boolean(estadoAutomatizacion?.buzonActivo);
  const tieneDatosCobro = Boolean(
    (dojo?.aliasCbu && dojo.aliasCbu.trim().length >= 3) ||
      (dojo?.datosPagoMovil && dojo.datosPagoMovil.trim().length >= 5)
  );
  const tieneWhatsapp = String(dojo?.telefonoWhatsapp || '').replace(/\D/g, '').length >= 8;
  const faltanPasosIniciales = !tieneDatosCobro || !buzonActivo || !tieneWhatsapp;

  const irAAjustes = (subTab = 'COBRO') => {
    setAjustesSubTab(subTab);
    setSeccionActiva('AJUSTES');
  };

  const copiarLinkPago = async () => {
    const urlPortal = `${window.location.origin}/pagar/${slugDojo}`;
    try {
      await navigator.clipboard.writeText(urlPortal);
      showToast({
        type: 'success',
        title: 'Link de pago copiado',
        message: 'Pegalo en WhatsApp para que tus alumnos suban su pago.',
      });
    } catch {
      showToast({ type: 'error', title: 'No se pudo copiar el enlace' });
    }
  };

  const handleSincronizarCuotas = async () => {
    setSincronizandoCuotas(true);
    try {
      const res = await api.sincronizarCuotas(slugDojo);
      showToast({
        type: 'success',
        title: 'Solvencia actualizada',
        message: res.mensaje,
      });
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({ type: 'error', title: 'Error al actualizar cuotas', message: err.message });
    } finally {
      setSincronizandoCuotas(false);
    }
  };

  const handleRegistrarPagoManual = async (alumno) => {
    setProcesandoAccionId(alumno.id);
    try {
      const res = await api.registrarPagoManual(slugDojo, alumno.id, {
        cuotaId: alumno.cuotaActual?.id,
        medioPago: `Efectivo en Tatami (${moneda})`,
      });
      showToast({
        type: 'success',
        title: '¡Alumno marcado Solvente!',
        message: res.mensaje,
      });
      setAlumnoDetalleSeleccionado(null);
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo registrar el pago',
        message: err.message,
      });
    } finally {
      setProcesandoAccionId(null);
    }
  };

  const handleConciliacionManual = async () => {
    setConciliandoManual(true);
    try {
      const res = await api.ejecutarConciliacion(slugDojo);
      const total = res.resultado?.totalConciliados || 0;
      showToast({
        type: total > 0 ? 'success' : 'info',
        title:
          total > 0
            ? `¡${total} pago${total > 1 ? 's' : ''} conciliado${total > 1 ? 's' : ''}!`
            : 'Sin nuevos pagos para emparejar',
        message:
          total > 0
            ? 'Los alumnos coincidentes ya figuran como Solventes.'
            : 'No se encontraron transferencias pendientes que coincidan todavía.',
      });
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({ type: 'error', title: 'Error al conciliar', message: err.message });
    } finally {
      setConciliandoManual(false);
    }
  };

  const handleEliminarAlumno = async (alumno) => {
    const confirmado = window.confirm(
      `¿Dar de baja a ${alumno.nombreCompleto}? Dejará de aparecer en la lista activa.`
    );
    if (!confirmado) return;
    try {
      await api.darDeBajaAlumno(slugDojo, alumno.id);
      showToast({
        type: 'info',
        title: 'Alumno dado de baja',
        message: `${alumno.nombreCompleto} fue desactivado.`,
      });
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({ type: 'error', title: 'Error al dar de baja', message: err.message });
    }
  };

  const handleExportarExcel = () => {
    if (!dashboard?.alumnos?.length) return;
    descargarReporteCuotasCSV({
      dojo: dashboard.dojo,
      periodo: dashboard.periodo,
      alumnos: dashboard.alumnos,
    });
    showToast({
      type: 'success',
      title: 'Excel (CSV) descargado',
      message: 'Listo para abrir en Microsoft Excel o Google Sheets.',
    });
  };

  const handleCopiarRecordatorio = async (alumno) => {
    const mensaje = construirRecordatorioWhatsApp({
      alumno,
      dojo: dashboard?.dojo,
      periodo: dashboard?.periodo,
    });
    try {
      await navigator.clipboard.writeText(mensaje);
      showToast({
        type: 'success',
        title: 'Mensaje copiado',
        message: `Recordatorio para ${alumno.nombreCompleto} listo para pegar en WhatsApp.`,
      });
    } catch {
      showToast({ type: 'error', title: 'No se pudo copiar el mensaje' });
    }
  };

  const handleAbrirWhatsApp = (alumno) => {
    const mensaje = construirRecordatorioWhatsApp({
      alumno,
      dojo: dashboard?.dojo,
      periodo: dashboard?.periodo,
    });
    const telLimpio = String(alumno?.telefono || '').replace(/\D/g, '');
    if (telLimpio.length < 8) {
      handleCopiarRecordatorio(alumno);
      return;
    }
    window.open(
      `https://wa.me/${telLimpio}?text=${encodeURIComponent(mensaje)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const alumnosFiltrados = useMemo(() => {
    const lista = dashboard?.alumnos || [];
    const term = busqueda.trim().toLowerCase();

    return lista.filter((al) => {
      const estado = al.cuotaActual?.estado || 'PENDIENTE';
      if (filtroEstado === 'SOLVENTE' && estado !== 'PAGADA') return false;
      if (filtroEstado === 'INSOLVENTE' && !['VENCIDA', 'PENDIENTE'].includes(estado)) return false;
      if (filtroEstado === 'REVISION' && estado !== 'EN_REVISION') return false;

      if (!term) return true;
      const enNombre = al.nombreCompleto.toLowerCase().includes(term);
      const enDoc = String(al.dni || '').toLowerCase().includes(term);
      const enTitulares = (al.titularesAlternativos || []).some((t) =>
        t.toLowerCase().includes(term)
      );
      return enNombre || enDoc || enTitulares;
    });
  }, [dashboard, filtroEstado, busqueda]);

  const totalInsolventes =
    (resumen?.cantidadAlumnosVencidos || 0) + (resumen?.cantidadAlumnosPendientes || 0);
  const totalPorVerificar = resumen?.cantidadAlumnosEnRevision || 0;
  const porcentajeCobranza = Math.min(100, Math.max(0, resumen?.porcentajeCobranza || 0));

  const equivRecaudadoBs =
    pais === 'VE'
      ? calcularEquivalenciaBolivares(
          resumen?.totalRecaudado,
          moneda,
          dojo?.tasaBcv,
          dojo?.tasaEuro
        )
      : null;

  if (cargando) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
          <p className="text-sm font-medium">Cargando panel del dojo...</p>
        </div>
      </div>
    );
  }

  if (errorCarga) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <AlertTriangle className="h-10 w-10 text-rose-500 mx-auto" />
          <h2 className="mt-3 text-lg font-bold text-slate-900">No se pudo cargar tu dojo</h2>
          <p className="mt-1 text-sm text-slate-600">{errorCarga}</p>
          <button
            type="button"
            onClick={() => cargarTodo()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <DojoLayout
      dojo={dojo}
      slugDojo={slugDojo}
      seccionActiva={seccionActiva}
      onCambiarSeccion={setSeccionActiva}
      buzonActivo={buzonActivo}
      badgeInsolventes={resumen?.cantidadAlumnosVencidos || 0}
      badgeBancoSinConciliar={datosMovimientos?.resumenMovimientos?.sinConciliar || 0}
      onCopiarLinkPago={copiarLinkPago}
    >
      {/* =====================================================================
          SECCIÓN 1: SOLVENCIA (VISTA PRINCIPAL MINIMALISTA)
          ===================================================================== */}
      {seccionActiva === 'SOLVENCIA' && (
        <div className="space-y-6">
          {/* Encabezado limpio */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Solvencia · {formatearPeriodo(periodo?.mes, periodo?.anio)}
              </h1>
              <p className="mt-0.5 text-sm text-slate-500">
                Control automático de quién está al día y a quién cobrarle por WhatsApp.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSincronizarCuotas}
                disabled={sincronizandoCuotas}
                title="Generar cuotas faltantes del mes y marcar vencidas las atrasadas"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${sincronizandoCuotas ? 'animate-spin' : ''}`}
                />
                Actualizar mes
              </button>
              <button
                type="button"
                onClick={handleExportarExcel}
                disabled={!dashboard?.alumnos?.length}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                Excel
              </button>
              <button
                type="button"
                onClick={() => {
                  setAlumnoEnEdicion(null);
                  setModalAlumnoAbierto(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 shadow-sm transition"
              >
                <UserPlus className="h-3.5 w-3.5 text-emerald-400" />
                Nuevo Alumno
              </button>
            </div>
          </div>

          {/* Checklist inicial de 3 pasos (desaparece automáticamente al completarse) */}
          {faltanPasosIniciales && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-3">
                <p className="text-sm font-bold text-slate-900">
                  ⚡ Completá estos 3 pasos gratuitos para activar la automatización
                </p>
                <span className="text-xs font-semibold text-slate-500">
                  {[tieneDatosCobro, buzonActivo, tieneWhatsapp].filter(Boolean).length}/3 listos
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => irAAjustes('COBRO')}
                  className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                    tieneDatosCobro
                      ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800'
                      : 'border-slate-200 bg-slate-50 hover:border-slate-300 text-slate-800'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      tieneDatosCobro
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-900 text-white'
                    }`}
                  >
                    {tieneDatosCobro ? <Check className="h-3.5 w-3.5" /> : '1'}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">Datos de cobro</p>
                    <p className="text-[11px] opacity-75 truncate">
                      {tieneDatosCobro
                        ? 'Configurado'
                        : pais === 'VE'
                          ? 'Cargar Pago Móvil'
                          : 'Cargar Alias / CBU'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => irAAjustes('CORREO')}
                  className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                    buzonActivo
                      ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800'
                      : 'border-amber-200 bg-amber-50/60 hover:border-amber-300 text-amber-900'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      buzonActivo ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-slate-950'
                    }`}
                  >
                    {buzonActivo ? <Check className="h-3.5 w-3.5" /> : '2'}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">Correo del banco</p>
                    <p className="text-[11px] opacity-80 truncate">
                      {buzonActivo ? 'Leyendo pagos solo' : 'Conectar Gmail / Outlook'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => irAAjustes('WHATSAPP')}
                  className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                    tieneWhatsapp
                      ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800'
                      : 'border-slate-200 bg-slate-50 hover:border-slate-300 text-slate-800'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      tieneWhatsapp ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white'
                    }`}
                  >
                    {tieneWhatsapp ? <Check className="h-3.5 w-3.5" /> : '3'}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">Tu WhatsApp</p>
                    <p className="text-[11px] opacity-75 truncate">
                      {tieneWhatsapp ? 'Conectado' : 'Agregar número'}
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* 3 Tarjetas KPI Limpias */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Solventes
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">
                  {resumen?.cantidadAlumnosAlDia || 0}
                </span>
                <span className="text-xs text-slate-500">
                  de {resumen?.totalAlumnosActivos || 0} alumnos
                </span>
              </div>
              <p className="mt-2 text-sm font-bold text-emerald-700">
                {fmtMonto(resumen?.totalRecaudado || 0)} cobrados
              </p>
              {equivRecaudadoBs && (
                <p className="text-xs text-slate-500 mt-0.5">≈ {equivRecaudadoBs.formateado}</p>
              )}
            </div>

            <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">
                  Insolventes / Pendientes
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">{totalInsolventes}</span>
                <span className="text-xs text-slate-500">
                  ({resumen?.cantidadAlumnosVencidos || 0} vencidos)
                </span>
              </div>
              <p className="mt-2 text-sm font-bold text-rose-600">
                {fmtMonto(resumen?.totalPendiente || 0)} por cobrar
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                  Por verificar
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Clock className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">{totalPorVerificar}</span>
                <span className="text-xs text-slate-500">comprobantes en espera</span>
              </div>
              <div className="mt-3">
                <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                  <span>Avance del mes</span>
                  <span className="font-bold text-slate-700">{porcentajeCobranza}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${porcentajeCobranza}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Buscador + Filtros rápidos */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'TODOS', label: 'Todos', count: dashboard?.alumnos?.length || 0 },
                  {
                    id: 'INSOLVENTE',
                    label: 'Insolventes',
                    count: totalInsolventes,
                  },
                  {
                    id: 'SOLVENTE',
                    label: 'Solventes',
                    count: resumen?.cantidadAlumnosAlDia || 0,
                  },
                  { id: 'REVISION', label: 'Por verificar', count: totalPorVerificar },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltroEstado(f.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      filtroEstado === f.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}{' '}
                    <span className="opacity-70 ml-0.5">({f.count})</span>
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder={`Buscar alumno o ${docLabel}...`}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Tabla minimalista de 4 columnas */}
            {alumnosFiltrados.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <Users className="h-10 w-10 text-slate-300 mx-auto" />
                <p className="mt-3 text-sm font-bold text-slate-700">
                  {(dashboard?.alumnos?.length || 0) === 0
                    ? 'Aún no tenés alumnos cargados'
                    : 'No hay alumnos con este filtro'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {(dashboard?.alumnos?.length || 0) === 0
                    ? 'Agregá tu primer alumno para empezar a controlar su solvencia automáticamente.'
                    : 'Probá cambiar el filtro o borrar la búsqueda.'}
                </p>
                {(dashboard?.alumnos?.length || 0) === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAlumnoEnEdicion(null);
                      setModalAlumnoAbierto(true);
                    }}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Agregar mi primer alumno
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3">Alumno</th>
                      <th className="px-4 py-3">Estado</th>
                      <th className="px-4 py-3">Cuota</th>
                      <th className="px-4 py-3 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {alumnosFiltrados.map((alumno) => {
                      const cuota = alumno.cuotaActual;
                      const estado = cuota?.estado || 'PENDIENTE';
                      const badge = obtenerBadgeSolvencia(estado);
                      const esSolvente = estado === 'PAGADA';
                      const monto = cuota?.montoEsperado ?? dojo?.cuotaMensualBase ?? 0;
                      const equivBs =
                        pais === 'VE'
                          ? calcularEquivalenciaBolivares(
                              monto,
                              moneda,
                              dojo?.tasaBcv,
                              dojo?.tasaEuro
                            )
                          : null;

                      return (
                        <tr key={alumno.id} className="hover:bg-slate-50/70 transition">
                          <td className="px-4 py-3.5">
                            <p className="font-semibold text-slate-900">{alumno.nombreCompleto}</p>
                            <p className="text-xs text-slate-500">
                              {docLabel}: {formatearDocumento(alumno.dni)}
                              {alumno.titularesAlternativos?.length > 0 && (
                                <span className="ml-2 text-slate-400">
                                  · Paga también: {alumno.titularesAlternativos[0]}
                                </span>
                              )}
                            </p>
                          </td>

                          <td className="px-4 py-3.5">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${badge.classes}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                              {badge.label}
                            </span>
                            {cuota?.fechaPago && (
                              <p className="mt-1 text-[11px] text-slate-400">
                                {formatearFechaAR(cuota.fechaPago, { incluirHora: false })}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3.5">
                            <p className="font-bold text-slate-900">{fmtMonto(monto)}</p>
                            {equivBs && (
                              <p className="text-[11px] text-slate-500">≈ {equivBs.formateado}</p>
                            )}
                          </td>

                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {!esSolvente ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleAbrirWhatsApp(alumno)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition"
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                    Cobrar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCopiarRecordatorio(alumno)}
                                    title="Copiar mensaje de cobro"
                                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={procesandoAccionId === alumno.id}
                                    onClick={() => handleRegistrarPagoManual(alumno)}
                                    title="Marcar pago en efectivo"
                                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 transition disabled:opacity-50"
                                  >
                                    <Banknote className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setAlumnoDetalleSeleccionado(alumno)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  Ver pago
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          SECCIÓN 2: ALUMNOS
          ===================================================================== */}
      {seccionActiva === 'ALUMNOS' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Alumnos</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Cargá tus alumnos y agregá pagadores alternativos si un familiar transfiere por ellos.
            </p>
          </div>
          <AlumnosCrudTab
            alumnos={dashboard?.alumnos || []}
            dojo={dojo}
            onNuevoAlumno={() => {
              setAlumnoEnEdicion(null);
              setModalAlumnoAbierto(true);
            }}
            onEditarAlumno={(al) => {
              setAlumnoEnEdicion(al);
              setModalAlumnoAbierto(true);
            }}
            onEliminarAlumno={handleEliminarAlumno}
          />
        </div>
      )}

      {/* =====================================================================
          SECCIÓN 3: BANCO (ENTRADAS Y CONCILIACIÓN)
          ===================================================================== */}
      {seccionActiva === 'BANCO' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Entradas del Banco
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Transferencias y Pagos Móviles leídos de tu correo y emparejados automáticamente.
            </p>
          </div>
          <MovimientosTab
            datosMovimientos={datosMovimientos}
            dojo={dojo}
            conciliando={conciliandoManual}
            onEjecutarConciliacion={handleConciliacionManual}
            onAbrirSimulador={() => setModalSimuladorAbierto(true)}
          />
        </div>
      )}

      {/* =====================================================================
          SECCIÓN 4: AJUSTES (COBRO, CORREO IMAP GRATIS, WHATSAPP)
          ===================================================================== */}
      {seccionActiva === 'AJUSTES' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Ajustes</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Configurá tus datos de cobro, conectá tu correo bancario gratis y vinculá tu WhatsApp.
            </p>
          </div>
          <ConfiguracionDojoTab
            dojo={dojo}
            slugDojo={slugDojo}
            buzonActivo={buzonActivo}
            estadoAutomatizacion={estadoAutomatizacion}
            subTabInicial={ajustesSubTab}
            onConfigActualizada={() => cargarTodo({ silencioso: true })}
          />
        </div>
      )}

      {/* Modales reutilizados */}
      <SimularCorreoModal
        abierto={modalSimuladorAbierto}
        onCerrar={() => setModalSimuladorAbierto(false)}
        slugDojo={slugDojo}
        dojo={dojo}
        alumnos={dashboard?.alumnos || []}
        onSimulacionExitosa={() => cargarTodo({ silencioso: true })}
      />

      <DetalleCuotaModal
        abierto={Boolean(alumnoDetalleSeleccionado)}
        alumno={alumnoDetalleSeleccionado}
        dojo={dojo}
        onCerrar={() => setAlumnoDetalleSeleccionado(null)}
        onRegistrarPagoManual={handleRegistrarPagoManual}
        procesandoPago={procesandoAccionId === alumnoDetalleSeleccionado?.id}
      />

      <AlumnoFormModal
        abierto={modalAlumnoAbierto}
        onCerrar={() => {
          setModalAlumnoAbierto(false);
          setAlumnoEnEdicion(null);
        }}
        slugDojo={slugDojo}
        dojo={dojo}
        alumnoEditar={alumnoEnEdicion}
        onGuardado={() => cargarTodo({ silencioso: true })}
      />
    </DojoLayout>
  );
}
