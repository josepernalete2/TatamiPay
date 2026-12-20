import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  LogOut,
  MessageCircle,
  RefreshCw,
  Settings,
  UserPlus,
} from 'lucide-react';
import api from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { formatCurrency, formatearPeriodo } from '../utils/formatters.js';
import { descargarReporteCuotasCSV } from '../utils/exportCsv.js';
import DojoLayout from '../layouts/DojoLayout.jsx';
import AlertasPagoTab from '../components/admin/dashboard/AlertasPagoTab.jsx';
import PorCobrarTab from '../components/admin/dashboard/PorCobrarTab.jsx';
import PagosConfirmadosTab from '../components/admin/dashboard/PagosConfirmadosTab.jsx';
import SimularCorreoModal from '../components/admin/SimularCorreoModal.jsx';
import DetalleCuotaModal from '../components/admin/DetalleCuotaModal.jsx';
import AlumnoFormModal from '../components/admin/AlumnoFormModal.jsx';
import MovimientosTab from '../components/admin/MovimientosTab.jsx';
import AlumnosCrudTab from '../components/admin/AlumnosCrudTab.jsx';
import ConfiguracionDojoTab from '../components/admin/ConfiguracionDojoTab.jsx';
import TasasBadgeBar from '../components/admin/TasasBadgeBar.jsx';

export default function AdminDojoPage() {
  const { slugDojo = 'mi-dojo' } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { usuario, cerrarSesion, refrescarSesion } = useAuth();
  const { showToast } = useToast();

  const ahoraInicial = new Date();
  const mesActualSistema = ahoraInicial.getMonth() + 1;
  const anioActualSistema = ahoraInicial.getFullYear();

  const [periodoSeleccionado, setPeriodoSeleccionado] = useState({
    mes: mesActualSistema,
    anio: anioActualSistema,
  });

  const [seccionActiva, setSeccionActiva] = useState('SOLVENCIA');
  const [pestanaAccion, setPestanaAccion] = useState('POR_COBRAR');
  const [pasoWizardInicial, setPasoWizardInicial] = useState(1);

  const [dashboard, setDashboard] = useState(null);
  const [resumenAccion, setResumenAccion] = useState(null);
  const [datosMovimientos, setDatosMovimientos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(null);

  const [modalSimuladorAbierto, setModalSimuladorAbierto] = useState(false);
  const [modalAlumnoAbierto, setModalAlumnoAbierto] = useState(false);
  const [alumnoEnEdicion, setAlumnoEnEdicion] = useState(null);
  const [alumnoDetalleSeleccionado, setAlumnoDetalleSeleccionado] = useState(null);
  const [procesandoId, setProcesandoId] = useState(null);
  const [aprobandoId, setAprobandoId] = useState(null);
  const [rechazandoId, setRechazandoId] = useState(null);
  const [conciliandoManual, setConciliandoManual] = useState(false);
  const [sincronizandoCuotas, setSincronizandoCuotas] = useState(false);

  const esMesActual =
    periodoSeleccionado.mes === mesActualSistema &&
    periodoSeleccionado.anio === anioActualSistema;

  const cambiarMes = (delta) => {
    setPeriodoSeleccionado((prev) => {
      const fecha = new Date(prev.anio, prev.mes - 1 + delta, 1);
      return {
        mes: fecha.getMonth() + 1,
        anio: fecha.getFullYear(),
      };
    });
  };

  const cargarTodo = useCallback(
    async ({ silencioso = false } = {}) => {
      if (!silencioso) setCargando(true);
      setErrorCarga(null);
      try {
        const [dashRes, resumenRes, movRes] = await Promise.all([
          api.obtenerDashboard(slugDojo, periodoSeleccionado),
          api.obtenerDashboardResumen(slugDojo, periodoSeleccionado),
          api.obtenerMovimientos(slugDojo),
        ]);
        setDashboard(dashRes);
        setResumenAccion(resumenRes);
        setDatosMovimientos(movRes);

        // Si hay alertas nuevas al cargar por primera vez, mostrar la pestaña de alertas
        if (!silencioso && (resumenRes?.alertas?.length || 0) > 0) {
          setPestanaAccion('ALERTAS');
        }
      } catch (err) {
        setErrorCarga(err.message);
      } finally {
        setCargando(false);
      }
    },
    [slugDojo, periodoSeleccionado]
  );

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);

  // Detectar retorno desde Google OAuth (?tab=configuracion&gmail=ok|error)
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const gmailParam = searchParams.get('gmail');
    if (!tabParam && !gmailParam) return;

    if (tabParam === 'configuracion' || gmailParam) {
      setSeccionActiva('AJUSTES');
      setPasoWizardInicial(3);
    }

    if (gmailParam === 'ok') {
      showToast({
        type: 'success',
        title: '¡Tu correo quedó conectado!',
        message: 'Ya verificaremos tus pagos automáticamente.',
      });
      cargarTodo({ silencioso: true });
    } else if (gmailParam === 'sin_permiso') {
      showToast({
        type: 'warning',
        title: 'Falta marcar el permiso de lectura en Google',
        message:
          'Vuelve a pulsar "Conectar con Google" y marca la casilla "Ver tus mensajes de correo electrónico".',
        duration: 8000,
      });
    } else if (gmailParam === 'error') {
      showToast({
        type: 'error',
        title: 'No se pudo conectar tu cuenta de Google',
        message: 'Intenta nuevamente desde el paso 3 de configuración.',
      });
    }

    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams, showToast, cargarTodo]);

  const dojo = dashboard?.dojo;
  const resumen = dashboard?.resumen;
  const periodo = dashboard?.periodo;
  const estadoAutomatizacion = dashboard?.estadoAutomatizacion;
  const buzonActivo = Boolean(estadoAutomatizacion?.buzonActivo);

  const alertas = resumenAccion?.alertas || [];
  const porCobrar = resumenAccion?.porCobrar || [];
  const confirmados = resumenAccion?.confirmados || [];

  const copiarLinkPago = async () => {
    const urlPortal = `${window.location.origin}/pagar/${slugDojo}`;
    try {
      await navigator.clipboard.writeText(urlPortal);
      showToast({
        type: 'success',
        title: 'Link de pago copiado',
        message: 'Compartilo por WhatsApp con tus alumnos.',
      });
    } catch {
      showToast({ type: 'error', title: 'No se pudo copiar el enlace' });
    }
  };

  const handleSincronizarCuotas = async () => {
    setSincronizandoCuotas(true);
    try {
      const res = await api.sincronizarCuotas(slugDojo);
      showToast({ type: 'success', title: 'Mes actualizado', message: res.mensaje });
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({ type: 'error', title: 'Error al actualizar', message: err.message });
    } finally {
      setSincronizandoCuotas(false);
    }
  };

  const handleRegistrarEfectivo = async (item) => {
    const targetAlumnoId = item.alumnoId || item.id;
    const targetCuotaId = item.cuotaId || item.cuotaActual?.id;
    if (!targetAlumnoId) return;

    setProcesandoId(targetAlumnoId);
    try {
      const res = await api.registrarPagoManual(slugDojo, targetAlumnoId, {
        cuotaId: targetCuotaId,
        medioPago: `Efectivo en Tatami (${dojo?.moneda || 'USD'})`,
      });
      showToast({ type: 'success', title: '¡Pago confirmado!', message: res.mensaje });
      setAlumnoDetalleSeleccionado(null);
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({ type: 'error', title: 'No se pudo registrar el pago', message: err.message });
    } finally {
      setProcesandoId(null);
    }
  };

  const handleGuardarAlumno = async (datosAlumno) => {
    try {
      if (alumnoEnEdicion?.id) {
        await api.actualizarAlumno(slugDojo, alumnoEnEdicion.id, datosAlumno);
        showToast({
          type: 'success',
          title: 'Alumno actualizado',
          message: `Los datos de ${datosAlumno.nombreCompleto} se guardaron correctamente.`,
        });
      } else {
        await api.crearAlumno(slugDojo, datosAlumno);
        showToast({
          type: 'success',
          title: '¡Alumno creado!',
          message: `${datosAlumno.nombreCompleto} ya figura en tu padrón y con su cuota generada.`,
        });
      }
      setAlumnoEnEdicion(null);
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: alumnoEnEdicion ? 'No se pudo actualizar el alumno' : 'No se pudo crear el alumno',
        message: err.message,
      });
      throw err;
    }
  };

  const handleVerDetalleItem = (item) => {
    const alumnoCompleto =
      (dashboard?.alumnos || []).find((a) => a.id === (item.alumnoId || item.id)) || null;
    if (alumnoCompleto) {
      setAlumnoDetalleSeleccionado(alumnoCompleto);
    }
  };

  const handleActualizarMontoCuota = async (cuotaId, montoEsperado) => {
    try {
      const res = await api.actualizarMontoCuota(slugDojo, cuotaId, montoEsperado);
      showToast({
        type: 'success',
        title: 'Monto actualizado',
        message: res.mensaje,
      });
      await cargarTodo({ silencioso: true });
      setAlumnoDetalleSeleccionado((prev) =>
        prev?.cuotaActual?.id === cuotaId
          ? {
              ...prev,
              cuotaActual: {
                ...prev.cuotaActual,
                montoEsperado: res.cuota?.montoEsperado ?? montoEsperado,
              },
            }
          : prev
      );
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo actualizar el monto',
        message: err.message,
      });
      throw err;
    }
  };

  const handleAprobarPago = async (item) => {
    const pagoId =
      item.comprobanteId ||
      item.cuotaActual?.ultimoComprobante?.id ||
      item.cuotaId ||
      item.cuotaActual?.id;
    if (!pagoId) return;

    const nombre = item.nombreCompleto || 'este alumno';
    if (!window.confirm(`¿Confirmar el pago de ${nombre} y marcar su cuota como pagada?`)) {
      return;
    }

    setAprobandoId(pagoId);
    try {
      const res = await api.aprobarPago(slugDojo, pagoId);
      showToast({
        type: 'success',
        title: '¡Pago confirmado!',
        message: res.mensaje,
      });
      setAlumnoDetalleSeleccionado(null);
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo confirmar el pago',
        message: err.message,
      });
    } finally {
      setAprobandoId(null);
    }
  };

  const handleRechazarYAvisar = async (item) => {
    const pagoId = item.comprobanteId || item.cuotaId;
    if (!pagoId) return;
    setRechazandoId(pagoId);
    try {
      const res = await api.rechazarPago(
        slugDojo,
        pagoId,
        item.motivoRechazo || 'El pago reportado no coincide con el banco.'
      );
      showToast({ type: 'info', title: 'Pago rechazado', message: res.mensaje });
      if (res.whatsappAvisoErrorUrl) {
        window.open(res.whatsappAvisoErrorUrl, '_blank', 'noopener,noreferrer');
      }
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({ type: 'error', title: 'Error al rechazar el pago', message: err.message });
    } finally {
      setRechazandoId(null);
    }
  };

  const handleConciliacionManual = async () => {
    setConciliandoManual(true);
    try {
      const res = await api.ejecutarConciliacion(slugDojo);
      const total = res.resultado?.totalConciliados || 0;
      showToast({
        type: total > 0 ? 'success' : 'info',
        title: total > 0 ? `¡${total} pago(s) confirmados!` : 'Sin nuevos pagos para cruzar',
      });
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({ type: 'error', title: 'Error al verificar pagos', message: err.message });
    } finally {
      setConciliandoManual(false);
    }
  };

  const handleEliminarAlumno = async (alumno) => {
    if (!window.confirm(`¿Dar de baja a ${alumno.nombreCompleto}?`)) return;
    try {
      await api.darDeBajaAlumno(slugDojo, alumno.id);
      showToast({ type: 'info', title: 'Alumno dado de baja' });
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
    showToast({ type: 'success', title: 'Excel (CSV) descargado' });
  };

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
            className="mt-4 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  // Bloqueo obligatorio de onboarding al primer ingreso para ADMIN_DOJO
  const requiereOnboardingObligatorio = Boolean(
    usuario?.rol === 'ADMIN_DOJO' && dojo && !dojo.onboardingCompletado
  );

  if (requiereOnboardingObligatorio) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <header className="border-b border-slate-800 bg-[#0F172A] text-white">
          <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-sm font-black text-slate-950">
                TP
              </div>
              <div>
                <p className="text-sm font-extrabold tracking-tight text-white">
                  Configuración inicial obligatoria
                </p>
                <p className="text-xs text-slate-400">
                  Completa estos pasos para activar tu dojo y desbloquear tu panel
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={cerrarSesion}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Salir</span>
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
          <ConfiguracionDojoTab
            dojo={dojo}
            slugDojo={slugDojo}
            estadoAutomatizacion={estadoAutomatizacion}
            pasoInicial={pasoWizardInicial}
            modoOnboardingObligatorio
            onSlugCambiado={(nuevoSlug) => {
              navigate(`/admin/${nuevoSlug}`, { replace: true });
            }}
            onOnboardingCompletado={async (slugFinal) => {
              await refrescarSesion();
              if (slugFinal && slugFinal !== slugDojo) {
                navigate(`/admin/${slugFinal}`, { replace: true });
              } else {
                await cargarTodo({ silencioso: true });
              }
            }}
            onConfigActualizada={() => cargarTodo({ silencioso: true })}
          />
        </main>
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
      badgeInsolventes={alertas.length + porCobrar.filter((p) => p.esVencido).length}
      badgeBancoSinConciliar={datosMovimientos?.resumenMovimientos?.sinConciliar || 0}
      onCopiarLinkPago={copiarLinkPago}
    >
      {/* SECCIÓN 1: PANEL PRINCIPAL DE SOLVENCIA (3 PESTAÑAS ORIENTADAS A ACCIÓN) */}
      {seccionActiva === 'SOLVENCIA' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
                  <button
                    type="button"
                    onClick={() => cambiarMes(-1)}
                    title="Mes anterior"
                    aria-label="Mes anterior"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span className="hidden md:inline">Anterior</span>
                  </button>
                  <h1 className="px-3 text-base sm:text-lg font-extrabold text-slate-900 tracking-tight capitalize">
                    {formatearPeriodo(
                      periodo?.mes || periodoSeleccionado.mes,
                      periodo?.anio || periodoSeleccionado.anio
                    )}
                  </h1>
                  <button
                    type="button"
                    onClick={() => cambiarMes(1)}
                    title="Mes siguiente"
                    aria-label="Mes siguiente"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <span className="hidden md:inline">Siguiente</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {!esMesActual && (
                  <button
                    type="button"
                    onClick={() =>
                      setPeriodoSeleccionado({
                        mes: mesActualSistema,
                        anio: anioActualSistema,
                      })
                    }
                    className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-100"
                  >
                    Volver al mes actual
                  </button>
                )}
              </div>

              <p className="mt-1.5 text-sm text-slate-500">
                Cobrado:{' '}
                <strong className="text-emerald-700">
                  {formatCurrency(resumen?.totalRecaudado || 0, dojo?.moneda, dojo?.pais)}
                </strong>{' '}
                · Por cobrar:{' '}
                <strong className="text-rose-600">
                  {formatCurrency(resumen?.totalPendiente || 0, dojo?.moneda, dojo?.pais)}
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSincronizarCuotas}
                disabled={sincronizandoCuotas}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${sincronizandoCuotas ? 'animate-spin' : ''}`} />
                Actualizar mes
              </button>
              <button
                type="button"
                onClick={handleExportarExcel}
                disabled={!dashboard?.alumnos?.length}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 shadow-sm"
              >
                <UserPlus className="h-3.5 w-3.5 text-emerald-400" />
                Nuevo Alumno
              </button>
            </div>
          </div>

          {/* Aviso amigable si aún no completó la configuración guiada */}
          {!dojo?.onboardingCompletado && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-amber-950">
                  ⚡ Terminá de configurar tu dojo en 2 minutos
                </p>
                <p className="text-xs text-amber-800 mt-0.5">
                  Completá tus datos de cobro, tu WhatsApp y tu correo de avisos para confirmar
                  pagos automáticamente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPasoWizardInicial(1);
                  setSeccionActiva('AJUSTES');
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 px-4 py-2 text-xs font-extrabold text-slate-950 transition"
              >
                <Settings className="h-3.5 w-3.5" />
                Abrir asistente
              </button>
            </div>
          )}

          {/* Barra de Tasas BCV oficiales (exclusiva para Venezuela) */}
          {dojo?.pais === 'VE' && <TasasBadgeBar />}

          {/* 3 Pestañas orientadas a acción */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setPestanaAccion('ALERTAS')}
              className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                pestanaAccion === 'ALERTAS'
                  ? 'border-rose-500 bg-rose-50/70 ring-1 ring-rose-500'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle
                  className={`h-5 w-5 ${alertas.length > 0 ? 'text-rose-600' : 'text-slate-400'}`}
                />
                <div>
                  <p className="text-sm font-extrabold text-slate-900">Alertas de Pago</p>
                  <p className="text-[11px] text-slate-500">Sin confirmar o repetidos</p>
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                  alertas.length > 0 ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {alertas.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPestanaAccion('POR_COBRAR')}
              className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                pestanaAccion === 'POR_COBRAR'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <MessageCircle
                  className={`h-5 w-5 ${
                    pestanaAccion === 'POR_COBRAR' ? 'text-emerald-400' : 'text-amber-600'
                  }`}
                />
                <div>
                  <p className="text-sm font-extrabold">Por Cobrar</p>
                  <p
                    className={`text-[11px] ${
                      pestanaAccion === 'POR_COBRAR' ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    Enviar recordatorio 1 clic
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                  pestanaAccion === 'POR_COBRAR'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {porCobrar.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPestanaAccion('CONFIRMADOS')}
              className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                pestanaAccion === 'CONFIRMADOS'
                  ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <div>
                  <p className="text-sm font-extrabold text-slate-900">Pagos Confirmados</p>
                  <p className="text-[11px] text-slate-500">Al día este mes</p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800">
                {confirmados.length}
              </span>
            </button>
          </div>

          {/* Contenido de la pestaña de acción activa */}
          {pestanaAccion === 'ALERTAS' && (
            <AlertasPagoTab
              alertas={alertas}
              dojo={dojo}
              aprobandoId={aprobandoId}
              rechazandoId={rechazandoId}
              onAprobarPago={handleAprobarPago}
              onRechazarYAvisar={handleRechazarYAvisar}
              onVerDetalle={handleVerDetalleItem}
            />
          )}

          {pestanaAccion === 'POR_COBRAR' && (
            <PorCobrarTab
              porCobrar={porCobrar}
              dojo={dojo}
              procesandoId={procesandoId}
              onRegistrarEfectivo={handleRegistrarEfectivo}
              onVerDetalle={handleVerDetalleItem}
            />
          )}

          {pestanaAccion === 'CONFIRMADOS' && (
            <PagosConfirmadosTab
              confirmados={confirmados}
              dojo={dojo}
              onVerDetalle={handleVerDetalleItem}
            />
          )}
        </div>
      )}

      {/* SECCIÓN 2: ALUMNOS */}
      {seccionActiva === 'ALUMNOS' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Alumnos</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Cargá tus alumnos y agregá familiares que suelen transferir por ellos.
            </p>
          </div>
          <AlumnosCrudTab
            alumnos={dashboard?.alumnos || []}
            dojo={dojo}
            diaVencimientoDefault={dojo?.diaVencimientoDefault || 10}
            onNuevoAlumno={() => {
              setAlumnoEnEdicion(null);
              setModalAlumnoAbierto(true);
            }}
            onEditarAlumno={(al) => {
              setAlumnoEnEdicion(al);
              setModalAlumnoAbierto(true);
            }}
            onDarDeBajaAlumno={handleEliminarAlumno}
          />
        </div>
      )}

      {/* SECCIÓN 3: BANCO */}
      {seccionActiva === 'BANCO' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Pagos recibidos en el Banco
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Historial automático de transferencias y Pagos Móviles detectados.
            </p>
          </div>
          <MovimientosTab
            datosMovimientos={datosMovimientos}
            dojo={dojo}
            cargando={cargando}
            conciliandoManual={conciliandoManual}
            onEjecutarConciliacion={handleConciliacionManual}
            onAbrirSimulador={() => setModalSimuladorAbierto(true)}
          />
        </div>
      )}

      {/* SECCIÓN 4: ASISTENTE DE CONFIGURACIÓN (4 PASOS) */}
      {seccionActiva === 'AJUSTES' && (
        <div className="space-y-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Configuración del Dojo
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              {dojo?.pais === 'AR'
                ? 'Seguí estos 4 pasos simples para dejar tu academia cobrando y verificando pagos sola.'
                : 'Sigue estos 4 pasos simples para dejar tu academia cobrando y verificando pagos sola.'}
            </p>
          </div>
          <ConfiguracionDojoTab
            dojo={dojo}
            slugDojo={slugDojo}
            estadoAutomatizacion={estadoAutomatizacion}
            pasoInicial={pasoWizardInicial}
            onSlugCambiado={(nuevoSlug) => {
              navigate(`/admin/${nuevoSlug}`, { replace: true });
            }}
            onConfigActualizada={() => cargarTodo({ silencioso: true })}
          />
        </div>
      )}

      {/* Modales */}
      <SimularCorreoModal
        isOpen={modalSimuladorAbierto}
        onClose={() => setModalSimuladorAbierto(false)}
        slugDojo={slugDojo}
        dojo={dojo}
        onConciliacionExitosa={() => cargarTodo({ silencioso: true })}
      />

      <DetalleCuotaModal
        alumno={alumnoDetalleSeleccionado}
        dojo={dojo}
        onClose={() => setAlumnoDetalleSeleccionado(null)}
        onRegistrarPagoEfectivo={handleRegistrarEfectivo}
        onAprobarPago={handleAprobarPago}
        onActualizarMontoCuota={handleActualizarMontoCuota}
        procesandoPago={procesandoId === alumnoDetalleSeleccionado?.id}
        aprobandoPago={Boolean(
          aprobandoId &&
            (aprobandoId === alumnoDetalleSeleccionado?.cuotaActual?.ultimoComprobante?.id ||
              aprobandoId === alumnoDetalleSeleccionado?.cuotaActual?.id)
        )}
      />

      <AlumnoFormModal
        isOpen={modalAlumnoAbierto}
        onClose={() => {
          setModalAlumnoAbierto(false);
          setAlumnoEnEdicion(null);
        }}
        alumnoEditar={alumnoEnEdicion}
        dojo={dojo}
        diaVencimientoDefault={dojo?.diaVencimientoDefault || 10}
        onGuardar={handleGuardarAlumno}
      />
    </DojoLayout>
  );
}
