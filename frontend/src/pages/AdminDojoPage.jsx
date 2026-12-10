import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Eye,
  HelpCircle,
  LayoutDashboard,
  Link2,
  Loader2,
  MailCheck,
  MessageCircle,
  Printer,
  Search,
  Settings,
  Smartphone,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import api from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import {
  ESTADOS_CUOTA_UI,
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
import AppTopBar from '../components/AppTopBar.jsx';
import SimularCorreoModal from '../components/admin/SimularCorreoModal.jsx';
import DetalleCuotaModal from '../components/admin/DetalleCuotaModal.jsx';
import AlumnoFormModal from '../components/admin/AlumnoFormModal.jsx';
import MovimientosTab from '../components/admin/MovimientosTab.jsx';
import AlumnosCrudTab from '../components/admin/AlumnosCrudTab.jsx';
import ConfiguracionDojoTab from '../components/admin/ConfiguracionDojoTab.jsx';

export default function AdminDojoPage() {
  const { slugDojo = 'mi-dojo' } = useParams();
  const { showToast } = useToast();

  const [pestanaActiva, setPestanaActiva] = useState('DASHBOARD');
  const [dashboard, setDashboard] = useState(null);
  const [datosMovimientos, setDatosMovimientos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(null);

  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const [busqueda, setBusqueda] = useState('');
  const [aliasCopiado, setAliasCopiado] = useState(false);
  const [linkAlumnosCopiado, setLinkAlumnosCopiado] = useState(false);
  const [mostrarCircuitoGuia, setMostrarCircuitoGuia] = useState(false);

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

  const dojo = dashboard?.dojo;
  const moneda = dojo?.moneda || 'USD';
  const pais = dojo?.pais || 'VE';
  const preset = obtenerPresetPais(pais);
  const docLabel = dojo?.identificadorFiscalLabel || preset.identificadorFiscalLabel;
  const pagoLabel = dojo?.datosTransferenciaLabel || preset.datosTransferenciaLabel;

  const fmtMonto = (val) => formatCurrency(val, moneda, pais);

  const copiarAlias = async () => {
    if (!dojo?.aliasCbu) return;
    try {
      await navigator.clipboard.writeText(dojo.aliasCbu);
      setAliasCopiado(true);
      showToast({
        type: 'info',
        title: 'Datos de pago copiados',
        description: `${dojo.aliasCbu} listo para compartir con tus alumnos.`,
        duration: 3000,
      });
      setTimeout(() => setAliasCopiado(false), 2000);
    } catch {
      // Fallback silencioso
    }
  };

  const copiarLinkPortalAlumnos = async () => {
    const slug = dojo?.slug || slugDojo;
    const urlPortal = `${window.location.origin}/pagar/${slug}`;
    try {
      await navigator.clipboard.writeText(urlPortal);
      setLinkAlumnosCopiado(true);
      showToast({
        type: 'success',
        title: 'Link de pago para alumnos copiado',
        description: `${urlPortal} — Pegalo en tu grupo de WhatsApp para que tus alumnos paguen y suban su comprobante.`,
        duration: 4500,
      });
      setTimeout(() => setLinkAlumnosCopiado(false), 2500);
    } catch {
      showToast({
        type: 'error',
        title: 'No pudimos copiar el link automáticamente',
        description: urlPortal,
      });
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
      title: 'Planilla Excel / CSV descargada',
      description: `Se exportaron ${alumnosFiltrados.length} alumno(s) en moneda ${moneda}.`,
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
        description: 'Pegalo directo en el chat de WhatsApp del alumno.',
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
            ? `Se emparejaron ${total} cuota(s) automáticamente`
            : 'Revisión completada: sin nuevas transferencias pendientes de emparejar',
        description: `Se revisaron ${res?.resultado?.movimientosEvaluados ?? 0} entrada(s) bancarias abiertas.`,
      });
      await cargarTodo({ silencioso: true });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Error al buscar coincidencias',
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
              ? `¡Además se emparejó automáticamente ${conciliadosNuevos} transferencia pendiente gracias al nuevo pagador!`
              : `Se guardaron los datos de ${payload.nombreCompleto}.`,
        });
      } else {
        await api.crearAlumno(slugDojo, payload);
        showToast({
          type: 'success',
          title: 'Nuevo alumno cargado',
          description: `${payload.nombreCompleto} ya figura en Cobros del Mes.`,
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
  const resumen = dashboard?.resumen;
  const periodo = dashboard?.periodo;
  const estadoAuto = dashboard?.estadoAutomatizacion;

  const alumnosFiltrados = useMemo(() => {
    return alumnos.filter((al) => {
      const estado = al.cuotaActual?.estado || 'PENDIENTE';
      if (filtroEstado !== 'TODOS' && estado !== filtroEstado) {
        return false;
      }
      if (busqueda.trim()) {
        const q = busqueda.toLowerCase();
        const coincideNombre = al.nombreCompleto.toLowerCase().includes(q);
        const coincideDoc = al.dni.toLowerCase().includes(q.replace(/[\s.]/g, ''));
        const coincideTitular = (al.titularesAlternativos || []).some((t) =>
          t.toLowerCase().includes(q)
        );
        return coincideNombre || coincideDoc || coincideTitular;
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
          <p className="text-sm font-medium">Cargando los cobros de tu dojo...</p>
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

      {/* Banner en Vivo de Estado del Buzón Bancario Automático */}
      <div className="border-b border-slate-200/80 bg-slate-100/80 print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          {estadoAuto?.buzonActivo ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 font-bold text-emerald-900 ring-1 ring-inset ring-emerald-600/25">
                <span>🟢 Escuchando transferencias bancarias automáticamente</span>
              </span>
              <span className="text-slate-600">
                Los avisos reenviados a{' '}
                <code className="font-mono font-semibold text-slate-800">
                  {dojo?.emailReceptor}
                </code>{' '}
                se leen solos y marcan en verde a tus alumnos.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 font-bold text-amber-950 ring-1 ring-inset ring-amber-600/30">
                <span>🟡 Modo Manual / Esperando conexión de correo bancario</span>
              </span>
              <span className="text-slate-600">
                Tus alumnos ya pueden subir comprobantes desde su link, o podés activar la lectura
                automática de tu banco.
              </span>
            </div>
          )}

          <div className="flex items-center gap-3 text-xs">
            {estadoAuto?.ultimoMovimientoRecibido && (
              <span className="hidden text-slate-500 lg:inline">
                Última entrada bancaria: {formatearFechaAR(estadoAuto.ultimoMovimientoRecibido)}
              </span>
            )}
            {!estadoAuto?.buzonActivo && (
              <button
                type="button"
                onClick={() => setPestanaActiva('CONFIGURACION')}
                className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-emerald-800 hover:underline"
              >
                <span>Ver cómo conectar mi banco</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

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
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                  {preset.bandera} {moneda}
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
                <button
                  type="button"
                  onClick={copiarAlias}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 font-mono font-semibold text-slate-800 transition hover:bg-slate-200"
                  title="Copiar datos de pago"
                >
                  <span>
                    {pagoLabel}: {dojo?.aliasCbu}
                  </span>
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
                  Valor cuota:{' '}
                  <strong className="text-slate-900">{fmtMonto(dojo?.cuotaMensualBase)}</strong>
                </span>
              </div>
            </div>

            {/* Acciones Claras: Copiar Link para Alumnos + Exportar Excel + Imprimir */}
            <div className="flex flex-wrap items-center gap-2.5 print:hidden">
              <button
                type="button"
                onClick={copiarLinkPortalAlumnos}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold shadow-sm transition ${
                  linkAlumnosCopiado
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-slate-800 bg-[#0F172A] text-white hover:bg-slate-800'
                }`}
              >
                {linkAlumnosCopiado ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span>¡Link para Alumnos Copiado!</span>
                  </>
                ) : (
                  <>
                    <Link2 className="h-4 w-4 text-emerald-400" />
                    <span>Copiar Link de Pago para Alumnos</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleExportarCSV}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"
              >
                <Download className="h-4 w-4" />
                <span>Exportar Excel (CSV)</span>
              </button>

              <button
                type="button"
                onClick={handleImprimirReporte}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <Printer className="h-4 w-4 text-slate-500" />
                <span className="hidden sm:inline">Imprimir</span>
              </button>
            </div>
          </div>

          {/* Navegación de las 4 Pestañas */}
          <nav className="-mb-6 mt-6 flex gap-1 overflow-x-auto border-t border-slate-100 pt-3 print:hidden">
            {[
              {
                id: 'DASHBOARD',
                label: 'Cobros del Mes',
                Icon: LayoutDashboard,
                badge: resumen?.totalAlumnosActivos,
              },
              {
                id: 'MOVIMIENTOS',
                label: 'Entradas del Banco',
                Icon: Wallet,
                badge:
                  (datosMovimientos?.resumenMovimientos?.cantidadAlertasDiscrepancia ?? 0) +
                  (datosMovimientos?.resumenMovimientos?.sinConciliar ?? 0),
                badgeAlert:
                  (datosMovimientos?.resumenMovimientos?.cantidadAlertasDiscrepancia ?? 0) > 0,
              },
              {
                id: 'ALUMNOS',
                label: 'Mis Alumnos',
                Icon: Users,
              },
              {
                id: 'CONFIGURACION',
                label: 'Configuración y Conexiones',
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
            {/* Subtítulo guía + Bloque colapsable "¿Cómo funciona TatamiPay?" */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:hidden">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">Cobros del Mes</h2>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Aquí ves de un vistazo quién ya pagó su cuota este mes y a quién le falta
                    pagar. No tenés que revisar fotos una por una.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setMostrarCircuitoGuia((v) => !v)}
                  className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 sm:self-auto"
                >
                  <HelpCircle className="h-4 w-4 text-emerald-600" />
                  <span>¿Cómo funciona TatamiPay? (Ver circuito en 3 pasos)</span>
                  {mostrarCircuitoGuia ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {mostrarCircuitoGuia && (
                <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 md:grid-cols-3 animate-fade-in">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F172A] text-xs font-extrabold text-emerald-400">
                        1
                      </span>
                      <Smartphone className="h-4 w-4 text-slate-700" />
                      <span className="text-xs font-bold text-slate-900">Link de pago</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">
                      El alumno transfiere (Pago Móvil, Zelle o banco) y sube su comprobante en tu
                      link sin claves.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F172A] text-xs font-extrabold text-emerald-400">
                        2
                      </span>
                      <MailCheck className="h-4 w-4 text-emerald-600" />
                      <span className="text-xs font-bold text-slate-900">Validación sola</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">
                      Tu banco avisa por correo y el sistema valida el pago solo, marcando al
                      alumno en verde &quot;Al día&quot;.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F172A] text-xs font-extrabold text-emerald-400">
                        3
                      </span>
                      <MessageCircle className="h-4 w-4 text-rose-600" />
                      <span className="text-xs font-bold text-slate-900">Cobro rápido</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">
                      Vos solo cobrás por WhatsApp en un clic a los que figuran en rojo o
                      pendientes.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Barra de Progreso de Recaudación Mensual */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Progreso de Cobranza ({formatearPeriodo(periodo?.mes, periodo?.anio)} · {moneda})
                  </span>
                  <div className="mt-1 flex flex-wrap items-baseline gap-2">
                    <span className="text-xl font-extrabold text-slate-900">
                      {fmtMonto(resumen?.totalRecaudado)}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      cobrados sobre un total esperado de{' '}
                      <strong className="text-slate-700">{fmtMonto(resumen?.totalEsperado)}</strong>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700 ring-1 ring-inset ring-emerald-600/25">
                    {porcentajeMeta}% cobrado
                  </span>
                </div>
              </div>

              <div className="mt-3.5 h-3 w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-inset ring-slate-200/70">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-700 ease-out"
                  style={{ width: `${porcentajeMeta}%` }}
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Ya cobrado: <strong>{fmtMonto(resumen?.totalRecaudado)}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  Comprobantes esperando al banco:{' '}
                  <strong>{fmtMonto(resumen?.totalEnRevision)}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  Cuotas vencidas: <strong>{fmtMonto(resumen?.totalVencido)}</strong>
                </span>
              </div>
            </div>

            {/* 4 Tarjetas KPI Superiores */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Ya Cobrado ({moneda})
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <TrendingUp className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
                  {fmtMonto(resumen?.totalRecaudado)}
                </p>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                  <span>Dinero confirmado</span>
                  <span className="font-bold text-emerald-700">
                    {resumen?.porcentajeCobranza ?? 0}% del total
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Falta Cobrar ({moneda})
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <Clock className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
                  {fmtMonto(resumen?.totalPendiente)}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  {(resumen?.cantidadAlumnosPendientes ?? 0) +
                    (resumen?.cantidadAlumnosVencidos ?? 0)}{' '}
                  alumnos aún no acreditados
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
                <p className="mt-2 text-xs text-emerald-700/90">Cuota validada para entrenar</p>
              </div>

              <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">
                    Cuotas Vencidas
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
                    ({fmtMonto(resumen?.totalVencido)})
                  </span>
                </div>
                <p className="mt-2 text-xs text-rose-700">
                  {totalAlertasActivas > (resumen?.cantidadAlumnosVencidos ?? 0)
                    ? '+ Comprobante con diferencia de monto'
                    : 'Reclamá por WhatsApp en 1 clic'}
                </p>
              </div>
            </div>

            {/* Estado vacío guiado si el dojo recién empieza con 0 alumnos */}
            {alumnos.length === 0 ? (
              <div className="rounded-3xl border-2 border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <UserPlus className="h-7 w-7" />
                </div>
                <h3 className="mt-4 text-lg font-extrabold text-slate-900">
                  ¡Tu dojo está limpio y listo para tus pruebas reales!
                </h3>
                <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600">
                  Configurá tus datos de cobro (país, moneda, Pago Móvil / Zelle / Alias y WhatsApp)
                  y cargá tu primer alumno para probar el circuito completo de pago y conciliación.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setAlumnoEnEdicion(null);
                      setModalAlumnoAbierto(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>Cargar mi primer alumno</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPestanaActiva('CONFIGURACION')}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
                  >
                    <Settings className="h-4 w-4 text-slate-500" />
                    <span>Configurar país, moneda y datos de pago</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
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
                        count: alumnos.filter((a) => a.cuotaActual?.estado === 'EN_REVISION')
                          .length,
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
                      placeholder={`Buscar alumno, ${preset.documentoCorto} o familiar...`}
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
                          <th className="px-5 py-3.5">Alumno & {docLabel}</th>
                          <th className="px-5 py-3.5">Pagadores Alternativos</th>
                          <th className="px-5 py-3.5 text-right">Cuota ({moneda})</th>
                          <th className="px-5 py-3.5">Fecha de Pago</th>
                          <th className="px-5 py-3.5">Estado</th>
                          <th className="px-5 py-3.5 text-right print:hidden">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {alumnosFiltrados.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-5 py-12 text-center text-sm text-slate-500"
                            >
                              No hay alumnos que coincidan con el filtro seleccionado.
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
                                    {preset.documentoCorto} {formatearDocumento(alumno.dni)} · Vence
                                    día {alumno.diaVencimientoEfectivo}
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
                                    <span className="text-xs text-slate-400">
                                      Transfiere a su nombre
                                    </span>
                                  )}
                                </td>

                                <td className="whitespace-nowrap px-5 py-4 text-right font-bold text-slate-900">
                                  {fmtMonto(cuota?.montoEsperado ?? dojo?.cuotaMensualBase)}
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
                                    <span className="text-slate-400">Falta pagar</span>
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
                                        ⚠ Diferencia en el monto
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
                                            <span>Cobrar por WhatsApp</span>
                                          </a>
                                        ) : null}
                                        <button
                                          type="button"
                                          onClick={() => handleCopiarRecordatorioWhatsApp(alumno)}
                                          title="Copiar texto del recordatorio al portapapeles"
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
                                      <span>{estado === 'PAGADA' ? 'Ver pago' : 'Detalle'}</span>
                                    </button>

                                    {estado !== 'PAGADA' && (
                                      <button
                                        type="button"
                                        disabled={procesandoAccionId === alumno.id}
                                        onClick={() => handleRegistrarPagoEfectivo(alumno)}
                                        title="Marcar cuota pagada en efectivo en el dojo"
                                        className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                                      >
                                        {procesandoAccionId === alumno.id ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                          <Banknote className="h-3.5 w-3.5 text-emerald-400" />
                                        )}
                                        <span>Pagó efectivo</span>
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
              </>
            )}
          </div>
        )}

        {pestanaActiva === 'MOVIMIENTOS' && (
          <MovimientosTab
            datosMovimientos={datosMovimientos}
            dojo={dojo}
            cargando={cargando}
            onEjecutarConciliacion={handleEjecutarConciliacionManual}
            conciliandoManual={conciliandoManual}
            onAbrirSimulador={() => setModalSimuladorAbierto(true)}
          />
        )}

        {pestanaActiva === 'ALUMNOS' && (
          <AlumnosCrudTab
            alumnos={alumnos}
            dojo={dojo}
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
            buzonActivo={Boolean(estadoAuto?.buzonActivo)}
            onConfigActualizada={() => cargarTodo({ silencioso: true })}
          />
        )}
      </main>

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
        onRegistrarPagoEfectivo={handleRegistrarPagoEfectivo}
        procesandoPago={Boolean(procesandoAccionId)}
      />

      <AlumnoFormModal
        isOpen={modalAlumnoAbierto}
        onClose={() => setModalAlumnoAbierto(false)}
        alumnoEditar={alumnoEnEdicion}
        dojo={dojo}
        diaVencimientoDefault={dojo?.diaVencimientoDefault ?? 10}
        onGuardar={handleGuardarAlumno}
      />
    </div>
  );
}
