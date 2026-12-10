import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  LayoutDashboard,
  Loader2,
  MessageCircle,
  Printer,
  Search,
  Settings,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import api from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import {
  ESTADOS_CUOTA_UI,
  formatearARS,
  formatearDNI,
  formatearFechaAR,
  formatearPeriodo,
} from '../utils/formatters.js';
import {
  construirRecordatorioWhatsApp,
  descargarReporteCuotasCSV,
} from '../utils/exportCsv.js';
import AppTopBar from '../components/AppTopBar.jsx';
import SimularCorreoModal from '../components/admin/SimularCorreoModal.jsx';
import DetalleCuotaModal from '../components/admin/DetalleCuotaModal.jsx';
import AlumnoFormModal from '../components/admin/AlumnoFormModal.jsx';
import MovimientosTab from '../components/admin/MovimientosTab.jsx';
import AlumnosCrudTab from '../components/admin/AlumnosCrudTab.jsx';
import ConfiguracionDojoTab from '../components/admin/ConfiguracionDojoTab.jsx';

export default function AdminDojoPage() {
  const { slugDojo = 'tauro' } = useParams();
  const { showToast } = useToast();

  // DASHBOARD | MOVIMIENTOS | ALUMNOS | CONFIGURACION
  const [pestanaActiva, setPestanaActiva] = useState('DASHBOARD');
  const [dashboard, setDashboard] = useState(null);
  const [datosMovimientos, setDatosMovimientos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(null);

  // Filtros del Dashboard de Cuotas
  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const [busqueda, setBusqueda] = useState('');
  const [aliasCopiado, setAliasCopiado] = useState(false);

  // Modales
  const [modalSimuladorAbierto, setModalSimuladorAbierto] = useState(false);
  const [alumnoDetalleSeleccionado, setAlumnoDetalleSeleccionado] = useState(null);
  const [modalAlumnoAbierto, setModalAlumnoAbierto] = useState(false);
  const [alumnoEnEdicion, setAlumnoEnEdicion] = useState(null);
  const [procesandoAccionId, setProcesandoAccionId] = useState(null);
  const [conciliandoManual, setConciliandoManual] = useState(false);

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

  const copiarAlias = async () => {
    if (!dashboard?.dojo?.aliasCbu) return;
    try {
      await navigator.clipboard.writeText(dashboard.dojo.aliasCbu);
      setAliasCopiado(true);
      showToast({
        type: 'info',
        title: 'Alias copiado al portapapeles',
        description: `${dashboard.dojo.aliasCbu} listo para compartir con tus alumnos.`,
        duration: 3000,
      });
      setTimeout(() => setAliasCopiado(false), 2000);
    } catch {
      // Fallback silencioso
    }
  };

  const handleExportarCSV = () => {
    if (!dashboard) return;
    descargarReporteCuotasCSV({
      dojo: dashboard.dojo,
      periodo: dashboard.periodo,
      alumnos: alumnosFiltrados,
    });
    showToast({
      type: 'success',
      title: 'Reporte Excel / CSV descargado',
      description: `Se exportaron ${alumnosFiltrados.length} alumno(s) con codificación UTF-8 para Excel.`,
      duration: 3500,
    });
  };

  const handleImprimirReporte = () => {
    window.print();
  };

  const construirUrlWhatsappAlumno = (alumno) => {
    if (!dashboard?.dojo) return null;
    const telefonoAlumnoLimpio = String(alumno?.telefono || '').replace(/\D/g, '');
    if (telefonoAlumnoLimpio.length < 8) return null;
    const mensaje = construirRecordatorioWhatsApp({
      alumno,
      dojo: dashboard.dojo,
      periodo: dashboard.periodo,
    });
    return `https://wa.me/${telefonoAlumnoLimpio}?text=${encodeURIComponent(mensaje)}`;
  };

  const handleCopiarRecordatorioWhatsApp = async (alumno) => {
    if (!dashboard?.dojo) return;
    const mensaje = construirRecordatorioWhatsApp({
      alumno,
      dojo: dashboard.dojo,
      periodo: dashboard.periodo,
    });

    try {
      await navigator.clipboard.writeText(mensaje);
      showToast({
        type: 'success',
        title: `Recordatorio WhatsApp copiado (${alumno.nombreCompleto.split(' ')[0]})`,
        description:
          'Pegalo directo en el chat de WhatsApp del alumno. Incluye monto, Alias y link de pago.',
      });
    } catch {
      showToast({
        type: 'error',
        title: 'No se pudo copiar al portapapeles',
        description: 'Verificá los permisos de tu navegador.',
      });
    }
  };

  const handleRegistrarPagoEfectivo = async (alumno) => {
    setProcesandoAccionId(alumno.id);
    try {
      await api.registrarPagoManual(slugDojo, alumno.id, {
        cuotaId: alumno.cuotaActual?.id,
        medioPago: 'Efectivo en Tatami',
      });
      showToast({
        type: 'success',
        title: 'Pago en efectivo registrado',
        description: `La cuota de ${alumno.nombreCompleto} quedó marcada Al día.`,
      });
      setAlumnoDetalleSeleccionado(null);
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo registrar el pago manual',
        description: err.message,
      });
    } finally {
      setProcesandoAccionId(null);
    }
  };

  const handleEjecutarConciliacionManual = async () => {
    setConciliandoManual(true);
    try {
      const res = await api.ejecutarConciliacion(slugDojo);
      const total = res?.resultado?.totalConciliados ?? 0;
      showToast({
        type: total > 0 ? 'success' : 'info',
        title:
          total > 0
            ? `Se conciliaron ${total} cuota(s) automáticamente`
            : 'Motor ejecutado: sin nuevas coincidencias pendientes',
        description: `Se evaluaron ${res?.resultado?.movimientosEvaluados ?? 0} movimiento(s) bancarios abiertos.`,
      });
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Error al ejecutar conciliación',
        description: err.message,
      });
    } finally {
      setConciliandoManual(false);
    }
  };

  const handleGuardarAlumno = async (payload) => {
    try {
      if (alumnoEnEdicion) {
        const res = await api.actualizarAlumno(slugDojo, alumnoEnEdicion.id, payload);
        const conciliadosNuevos = res?.conciliacion?.totalConciliados ?? 0;
        showToast({
          type: 'success',
          title: 'Alumno actualizado correctamente',
          description:
            conciliadosNuevos > 0
              ? `¡Además se concilió automáticamente ${conciliadosNuevos} transferencia pendiente gracias a los nuevos datos!`
              : `Se guardaron los datos de ${payload.nombreCompleto}.`,
        });
      } else {
        await api.crearAlumno(slugDojo, payload);
        showToast({
          type: 'success',
          title: 'Nuevo alumno inscripto',
          description: `${payload.nombreCompleto} ya figura con su cuota del mes generada.`,
        });
      }
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Error al guardar alumno',
        description: err.message,
      });
      throw err;
    }
  };

  const handleDarDeBajaAlumno = async (alumno) => {
    const confirmar = window.confirm(
      `¿Querés dar de baja a ${alumno.nombreCompleto} del listado activo del dojo?`
    );
    if (!confirmar) return;

    try {
      await api.darDeBajaAlumno(slugDojo, alumno.id);
      showToast({
        type: 'info',
        title: 'Alumno dado de baja',
        description: `${alumno.nombreCompleto} pasó a estado inactivo.`,
      });
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo dar de baja al alumno',
        description: err.message,
      });
    }
  };

  const alumnos = dashboard?.alumnos || [];
  const dojo = dashboard?.dojo;
  const resumen = dashboard?.resumen;
  const periodo = dashboard?.periodo;

  const alumnosFiltrados = useMemo(() => {
    return alumnos.filter((al) => {
      const estado = al.cuotaActual?.estado || 'PENDIENTE';
      if (filtroEstado !== 'TODOS' && estado !== filtroEstado) {
        return false;
      }
      if (busqueda.trim()) {
        const q = busqueda.toLowerCase();
        const coincideNombre = al.nombreCompleto.toLowerCase().includes(q);
        const coincideDni = al.dni.includes(q.replace(/\D/g, '') || '__');
        const coincideTitular = (al.titularesAlternativos || []).some((t) =>
          t.toLowerCase().includes(q)
        );
        return coincideNombre || coincideDni || coincideTitular;
      }
      return true;
    });
  }, [alumnos, filtroEstado, busqueda]);

  const totalAlertasActivas =
    (datosMovimientos?.resumenMovimientos?.cantidadAlertasDiscrepancia ?? 0) +
    (resumen?.cantidadAlumnosVencidos ?? 0);

  const porcentajeMeta = Math.min(100, Math.max(0, resumen?.porcentajeCobranza ?? 0));

  if (cargando) {
    return (
      <div className="min-h-screen bg-slate-50">
        <AppTopBar slugDojoActual={slugDojo} />
        <div className="flex min-h-[75vh] flex-col items-center justify-center gap-3 text-slate-600">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
          <p className="text-sm font-medium">Cargando panel ejecutivo del dojo...</p>
        </div>
      </div>
    );
  }

  if (errorCarga) {
    return (
      <div className="min-h-screen bg-slate-50">
        <AppTopBar slugDojoActual={slugDojo} />
        <div className="mx-auto max-w-2xl px-4 py-16">
          <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">
              No pudimos cargar el panel del dojo
            </h2>
            <p className="mt-2 text-sm text-slate-600">{errorCarga}</p>
            <button
              type="button"
              onClick={() => cargarTodo()}
              className="mt-5 rounded-xl bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Reintentar
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16 print:bg-white print:pb-0">
      <AppTopBar slugDojoActual={slugDojo} />

      {/* Header Ejecutivo del Dojo */}
      <header className="border-b border-slate-200 bg-white print:border-b-2 print:border-slate-900">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                  {dojo?.nombre}
                </h1>
                <span className="rounded-full bg-slate-900 px-3 py-0.5 text-xs font-semibold text-white">
                  {formatearPeriodo(periodo?.mes, periodo?.anio)}
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
                <button
                  type="button"
                  onClick={copiarAlias}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 font-mono font-semibold text-slate-800 transition hover:bg-slate-200"
                  title="Copiar Alias CBU/CVU"
                >
                  <span>Alias: {dojo?.aliasCbu}</span>
                  {aliasCopiado ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-slate-500" />
                  )}
                </button>

                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  {dojo?.bancoPrincipal}
                </span>

                <span className="inline-flex items-center gap-1.5 font-medium">
                  Cuota base:{' '}
                  <strong className="text-slate-900">
                    {formatearARS(dojo?.cuotaMensualBase)}
                  </strong>
                </span>
              </div>
            </div>

            {/* Acciones Ejecutivas: Imprimir y Exportar Reporte Excel/CSV */}
            <div className="flex flex-wrap items-center gap-2.5 print:hidden">
              <button
                type="button"
                onClick={handleImprimirReporte}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <Printer className="h-4 w-4 text-slate-500" />
                <span>Imprimir</span>
              </button>

              <button
                type="button"
                onClick={handleExportarCSV}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"
              >
                <Download className="h-4 w-4" />
                <span>Exportar Reporte (CSV/Excel)</span>
              </button>
            </div>
          </div>

          {/* Navegación de las 4 Pestañas del Panel Sensei */}
          <nav className="-mb-6 mt-6 flex gap-1 overflow-x-auto border-t border-slate-100 pt-3 print:hidden">
            {[
              {
                id: 'DASHBOARD',
                label: 'Dashboard de Cuotas',
                Icon: LayoutDashboard,
                badge: resumen?.totalAlumnosActivos,
              },
              {
                id: 'MOVIMIENTOS',
                label: 'Movimientos Bancarios',
                Icon: Wallet,
                badge:
                  (datosMovimientos?.resumenMovimientos?.cantidadAlertasDiscrepancia ?? 0) +
                  (datosMovimientos?.resumenMovimientos?.sinConciliar ?? 0),
                badgeAlert:
                  (datosMovimientos?.resumenMovimientos?.cantidadAlertasDiscrepancia ?? 0) > 0,
              },
              {
                id: 'ALUMNOS',
                label: 'Gestión de Alumnos',
                Icon: Users,
              },
              {
                id: 'CONFIGURACION',
                label: 'Configuración del Dojo',
                Icon: Settings,
              },
            ].map((tab) => {
              const activa = pestanaActiva === tab.id;
              const IconComp = tab.Icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPestanaActiva(tab.id)}
                  className={`inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition ${
                    activa
                      ? 'border-emerald-600 text-slate-900'
                      : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                  }`}
                >
                  <IconComp
                    className={`h-4 w-4 ${activa ? 'text-emerald-600' : 'text-slate-400'}`}
                  />
                  <span>{tab.label}</span>
                  {tab.badge > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        tab.badgeAlert
                          ? 'bg-rose-100 text-rose-700'
                          : activa
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Contenido Principal */}
      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {pestanaActiva === 'DASHBOARD' && (
          <div className="space-y-6">
            {/* Barra de Progreso de Recaudación Mensual */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Progreso de Recaudación Mensual ({formatearPeriodo(periodo?.mes, periodo?.anio)})
                  </span>
                  <div className="mt-1 flex flex-wrap items-baseline gap-2">
                    <span className="text-xl font-extrabold text-slate-900">
                      {formatearARS(resumen?.totalRecaudado)}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      cobrados sobre un objetivo esperado de{' '}
                      <strong className="text-slate-700">
                        {formatearARS(resumen?.totalEsperado)}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700 ring-1 ring-inset ring-emerald-600/25">
                    {porcentajeMeta}% cobrado
                  </span>
                </div>
              </div>

              {/* Barra animada */}
              <div className="mt-3.5 h-3 w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-inset ring-slate-200/70">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-700 ease-out"
                  style={{ width: `${porcentajeMeta}%` }}
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Al día: <strong>{formatearARS(resumen?.totalRecaudado)}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  En revisión: <strong>{formatearARS(resumen?.totalEnRevision)}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  Vencido: <strong>{formatearARS(resumen?.totalVencido)}</strong>
                </span>
              </div>
            </div>

            {/* 4 Tarjetas KPI Superiores */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Recaudado del Mes
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <TrendingUp className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
                  {formatearARS(resumen?.totalRecaudado)}
                </p>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                  <span>Ingreso acreditado</span>
                  <span className="font-bold text-emerald-700">
                    {resumen?.porcentajeCobranza ?? 0}% del mes
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Pendiente por Cobrar
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <Clock className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
                  {formatearARS(resumen?.totalPendiente)}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  {(resumen?.cantidadAlumnosPendientes ?? 0) +
                    (resumen?.cantidadAlumnosVencidos ?? 0)}{' '}
                  cuotas por acreditar
                </p>
              </div>

              <div className="rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                    Alumnos Al Día
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-white">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <p className="text-2xl font-extrabold text-emerald-700">
                    {resumen?.cantidadAlumnosAlDia ?? 0}
                  </p>
                  <span className="text-xs font-medium text-slate-500">
                    de {resumen?.totalAlumnosActivos ?? 0} activos
                  </span>
                </div>
                <p className="mt-2 text-xs text-emerald-700/90">Habilitados para entrenar</p>
              </div>

              <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">
                    Cuotas Vencidas / Alertas
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500 text-white">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <p className="text-2xl font-extrabold text-rose-600">
                    {resumen?.cantidadAlumnosVencidos ?? 0}
                  </p>
                  <span className="text-xs font-medium text-slate-500">
                    ({formatearARS(resumen?.totalVencido)})
                  </span>
                </div>
                <p className="mt-2 text-xs text-rose-700">
                  {totalAlertasActivas > (resumen?.cantidadAlumnosVencidos ?? 0)
                    ? '+ Discrepancia de comprobante detectada'
                    : 'Enviá recordatorio por WhatsApp en 1 clic'}
                </p>
              </div>
            </div>

            {/* Filtros rápidos por estado y buscador */}
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center print:hidden">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'TODOS', label: 'Todos', count: alumnos.length },
                  {
                    id: 'PAGADA',
                    label: 'Al día',
                    count: alumnos.filter((a) => a.cuotaActual?.estado === 'PAGADA').length,
                  },
                  {
                    id: 'PENDIENTE',
                    label: 'Pendiente',
                    count: alumnos.filter((a) => a.cuotaActual?.estado === 'PENDIENTE').length,
                  },
                  {
                    id: 'EN_REVISION',
                    label: 'En revisión',
                    count: alumnos.filter((a) => a.cuotaActual?.estado === 'EN_REVISION').length,
                  },
                  {
                    id: 'VENCIDA',
                    label: 'Vencida',
                    count: alumnos.filter((a) => a.cuotaActual?.estado === 'VENCIDA').length,
                  },
                ].map((f) => {
                  const activo = filtroEstado === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFiltroEstado(f.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        activo
                          ? 'bg-[#0F172A] text-white shadow-sm'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                      }`}
                    >
                      <span>{f.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                          activo ? 'bg-slate-700 text-slate-100' : 'bg-white text-slate-600'
                        }`}
                      >
                        {f.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full md:w-72">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar alumno, DNI o familiar..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            {/* Tabla principal de Alumnos y Estado de Cuotas */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5">Alumno & DNI</th>
                      <th className="px-5 py-3.5">Titulares Alternativos</th>
                      <th className="px-5 py-3.5 text-right">Cuota (ARS)</th>
                      <th className="px-5 py-3.5">Fecha de Pago</th>
                      <th className="px-5 py-3.5">Estado</th>
                      <th className="px-5 py-3.5 text-right print:hidden">Acciones Rápidas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {alumnosFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-500">
                          No hay alumnos que coincidan con el filtro actual.
                        </td>
                      </tr>
                    ) : (
                      alumnosFiltrados.map((alumno) => {
                        const cuota = alumno.cuotaActual;
                        const estado = cuota?.estado || 'PENDIENTE';
                        const cfg = ESTADOS_CUOTA_UI[estado] || ESTADOS_CUOTA_UI.PENDIENTE;
                        const tieneDiscrepancia =
                          cuota?.ultimoComprobante?.estadoValidacion === 'DISCREPANCIA';
                        const mostrarRecordatorioWA =
                          estado === 'PENDIENTE' || estado === 'VENCIDA';
                        const urlWaDirecto = mostrarRecordatorioWA
                          ? construirUrlWhatsappAlumno(alumno)
                          : null;

                        return (
                          <tr key={alumno.id} className="transition hover:bg-slate-50/80">
                            <td className="px-5 py-4">
                              <p className="font-bold text-slate-900">{alumno.nombreCompleto}</p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                DNI {formatearDNI(alumno.dni)} · Vence día{' '}
                                {alumno.diaVencimientoEfectivo}
                              </p>
                            </td>

                            <td className="px-5 py-4">
                              {alumno.titularesAlternativos?.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {alumno.titularesAlternativos.map((t, idx) => (
                                    <span
                                      key={idx}
                                      className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                                    >
                                      {t}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>

                            <td className="whitespace-nowrap px-5 py-4 text-right font-bold text-slate-900">
                              {formatearARS(cuota?.montoEsperado ?? dojo?.cuotaMensualBase)}
                            </td>

                            <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-600">
                              {cuota?.fechaPago ? (
                                <div>
                                  <p className="font-medium text-slate-800">
                                    {formatearFechaAR(cuota.fechaPago, { incluirHora: false })}
                                  </p>
                                  {cuota.movimientoConciliado && (
                                    <p className="text-[11px] text-emerald-700">
                                      {cuota.movimientoConciliado.bancoOrigen}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400">Sin acreditar</span>
                              )}
                            </td>

                            <td className="whitespace-nowrap px-5 py-4">
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.badgeClass}`}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
                                  {cfg.label}
                                </span>
                                {tieneDiscrepancia && (
                                  <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                    ⚠ Monto distinto
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-5 py-4 text-right print:hidden">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {mostrarRecordatorioWA && (
                                  <div className="inline-flex items-center">
                                    {urlWaDirecto ? (
                                      <a
                                        href={urlWaDirecto}
                                        target="_blank"
                                        rel="noreferrer"
                                        title={`Abrir WhatsApp de ${alumno.nombreCompleto} con el recordatorio listo`}
                                        className="inline-flex items-center gap-1 rounded-l-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
                                      >
                                        <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                                        <span>WhatsApp</span>
                                      </a>
                                    ) : null}
                                    <button
                                      type="button"
                                      onClick={() => handleCopiarRecordatorioWhatsApp(alumno)}
                                      title="Copiar mensaje de recordatorio al portapapeles"
                                      className={`inline-flex items-center gap-1 border border-emerald-200 bg-white px-2 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-50 ${
                                        urlWaDirecto ? '-ml-px rounded-r-lg' : 'rounded-lg'
                                      }`}
                                    >
                                      <Copy className="h-3.5 w-3.5 text-emerald-600" />
                                      {!urlWaDirecto && <span>Copiar aviso</span>}
                                    </button>
                                  </div>
                                )}

                                <button
                                  type="button"
                                  onClick={() => setAlumnoDetalleSeleccionado(alumno)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                                >
                                  <Eye className="h-3.5 w-3.5 text-slate-500" />
                                  <span>{estado === 'PAGADA' ? 'Comprobante' : 'Detalle'}</span>
                                </button>

                                {estado !== 'PAGADA' && (
                                  <button
                                    type="button"
                                    disabled={procesandoAccionId === alumno.id}
                                    onClick={() => handleRegistrarPagoEfectivo(alumno)}
                                    title="Registrar pago manual en efectivo en el tatami"
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                                  >
                                    {procesandoAccionId === alumno.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Banknote className="h-3.5 w-3.5 text-emerald-400" />
                                    )}
                                    <span>Efectivo</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {pestanaActiva === 'MOVIMIENTOS' && (
          <MovimientosTab
            datosMovimientos={datosMovimientos}
            cargando={cargando}
            onEjecutarConciliacion={handleEjecutarConciliacionManual}
            conciliandoManual={conciliandoManual}
            onAbrirSimulador={() => setModalSimuladorAbierto(true)}
          />
        )}

        {pestanaActiva === 'ALUMNOS' && (
          <AlumnosCrudTab
            alumnos={alumnos}
            diaVencimientoDefault={dojo?.diaVencimientoDefault ?? 10}
            onNuevoAlumno={() => {
              setAlumnoEnEdicion(null);
              setModalAlumnoAbierto(true);
            }}
            onEditarAlumno={(al) => {
              setAlumnoEnEdicion(al);
              setModalAlumnoAbierto(true);
            }}
            onDarDeBajaAlumno={handleDarDeBajaAlumno}
          />
        )}

        {pestanaActiva === 'CONFIGURACION' && (
          <ConfiguracionDojoTab
            dojo={dojo}
            slugDojo={slugDojo}
            onConfigActualizada={() => cargarTodo({ silencioso: true })}
          />
        )}
      </main>

      {/* Modal Simular Correo Bancario (herramienta de prueba invocada desde Movimientos) */}
      <SimularCorreoModal
        isOpen={modalSimuladorAbierto}
        onClose={() => setModalSimuladorAbierto(false)}
        slugDojo={slugDojo}
        onConciliacionExitosa={() => cargarTodo({ silencioso: true })}
      />

      {/* Modal Detalle de Comprobante / Cuota */}
      <DetalleCuotaModal
        alumno={alumnoDetalleSeleccionado}
        onClose={() => setAlumnoDetalleSeleccionado(null)}
        onRegistrarPagoEfectivo={handleRegistrarPagoEfectivo}
        procesandoPago={Boolean(procesandoAccionId)}
      />

      {/* Modal CRUD Alumno con Chips de Titulares Alternativos */}
      <AlumnoFormModal
        isOpen={modalAlumnoAbierto}
        onClose={() => setModalAlumnoAbierto(false)}
        alumnoEditar={alumnoEnEdicion}
        diaVencimientoDefault={dojo?.diaVencimientoDefault ?? 10}
        onGuardar={handleGuardarAlumno}
      />
    </div>
  );
}
