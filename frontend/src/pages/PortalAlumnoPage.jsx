import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Loader2 } from 'lucide-react';
import api from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import {
  calcularEquivalenciaBolivares,
  getRegionalConfig,
  parseDatosPagoMovil,
} from '../utils/regionalConfig.js';
import PasoIdentificacion from '../components/portal/PasoIdentificacion.jsx';
import DatosBancariosCard from '../components/portal/DatosBancariosCard.jsx';
import FormularioReportePago from '../components/portal/FormularioReportePago.jsx';
import EstadoVerificacionLive from '../components/portal/EstadoVerificacionLive.jsx';

export default function PortalAlumnoPage() {
  const { slugDojo } = useParams();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const [dojoInfo, setDojoInfo] = useState(null);
  const [cargandoDojo, setCargandoDojo] = useState(true);
  const [errorDojo, setErrorDojo] = useState(null);

  const [paso, setPaso] = useState(1);

  // Paso 1: Identificación
  const [dniBusqueda, setDniBusqueda] = useState('');
  const [buscandoAlumno, setBuscandoAlumno] = useState(false);
  const [alumnoEncontrado, setAlumnoEncontrado] = useState(null);
  const [cuotaSeleccionada, setCuotaSeleccionada] = useState(null);

  // Paso 2: Formulario de reporte híbrido
  const [metodoPago, setMetodoPago] = useState('');
  const [referencia, setReferencia] = useState('');
  const [bancoOrigen, setBancoOrigen] = useState('');
  const [archivoComprobante, setArchivoComprobante] = useState(null);
  const [telefonoPagador, setTelefonoPagador] = useState('');
  const [documentoPagador, setDocumentoPagador] = useState('');
  const [enviando, setEnviando] = useState(false);

  // Paso 3: Verificación en vivo
  const [resultadoEnvio, setResultadoEnvio] = useState(null);

  const buscarAlumnoPorTermino = useCallback(
    async (termino, { silencioso = false } = {}) => {
      const valor = String(termino || '').trim();
      if (valor.replace(/\D/g, '').length < 6 || !slugDojo) {
        if (!silencioso) {
          showToast({
            type: 'warning',
            title: 'Documento incompleto',
            message: 'Ingresa tu número completo de documento (al menos 6 dígitos).',
          });
        }
        return;
      }

      setBuscandoAlumno(true);
      try {
        const res = await api.buscarAlumnoPorDniONombre(slugDojo, valor);
        const alumno = res.resultados?.[0] || null;

        if (!alumno) {
          if (!silencioso) {
            showToast({
              type: 'error',
              title: 'No encontramos tu documento',
              message: 'Revisá el número ingresado o consultá con tu profesor.',
            });
          }
          setAlumnoEncontrado(null);
          return;
        }

        setAlumnoEncontrado(alumno);
        setCuotaSeleccionada(alumno.cuotasPendientes?.[0] || null);
      } catch (err) {
        if (!silencioso) {
          showToast({ type: 'error', title: 'Error al consultar tu cuota', message: err.message });
        }
      } finally {
        setBuscandoAlumno(false);
      }
    },
    [slugDojo, showToast]
  );

  // Cargar datos públicos del dojo y auto-buscar si el link de WhatsApp trae identificador
  useEffect(() => {
    let cancelado = false;
    async function cargarInicial() {
      if (!slugDojo) {
        setErrorDojo('Pedile a tu academia el enlace oficial de pago.');
        setCargandoDojo(false);
        return;
      }
      setCargandoDojo(true);
      setErrorDojo(null);
      try {
        const res = await api.obtenerInfoPublicaDojo(slugDojo);
        if (!cancelado) {
          setDojoInfo(res.dojo);
          setMetodoPago(res.dojo?.pais === 'AR' ? 'TRANSFERENCIA' : 'PAGO_MOVIL');
        }

        const paramAuto =
          searchParams.get('dni') ||
          searchParams.get('alumno') ||
          searchParams.get('token') ||
          searchParams.get('q');
        if (!cancelado && paramAuto) {
          setDniBusqueda(paramAuto);
          await buscarAlumnoPorTermino(paramAuto, { silencioso: true });
        }
      } catch (err) {
        if (!cancelado) setErrorDojo(err.message);
      } finally {
        if (!cancelado) setCargandoDojo(false);
      }
    }
    cargarInicial();
    return () => {
      cancelado = true;
    };
  }, [slugDojo, searchParams, buscarAlumnoPorTermino]);

  if (cargandoDojo) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 px-4 text-slate-500">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
        <p className="text-sm font-medium">Cargando portal de pago...</p>
      </div>
    );
  }

  if (errorDojo || !dojoInfo) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-[400px] rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <AlertTriangle className="h-10 w-10 text-amber-500 mx-auto" />
          <h1 className="mt-3 text-lg font-extrabold text-slate-900">Academia no encontrada</h1>
          <p className="mt-1.5 text-xs text-slate-600">
            {errorDojo || 'Pedile a tu profesor el enlace directo de pago de tu dojo.'}
          </p>
          <Link
            to="/login"
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-[#0F172A] px-5 py-2.5 text-xs font-bold text-white"
          >
            Ir al inicio
          </Link>
        </div>
      </div>
    );
  }

  const pais = dojoInfo.pais === 'AR' ? 'AR' : 'VE';
  const moneda = dojoInfo.moneda || (pais === 'AR' ? 'ARS' : 'USD');
  const reg = getRegionalConfig(pais);
  const datosPm =
    pais === 'VE' ? parseDatosPagoMovil(dojoInfo.datosPagoMovil, dojoInfo.bancoPrincipal) : null;

  const montoReferencia = cuotaSeleccionada?.montoEsperado ?? dojoInfo.cuotaMensualBase;
  const equivalenciaBs =
    pais === 'VE'
      ? calcularEquivalenciaBolivares(
          montoReferencia,
          moneda,
          dojoInfo.tasaBcv,
          dojoInfo.tasaEuro
        )
      : null;

  const handleBuscarSubmit = (e) => {
    e.preventDefault();
    buscarAlumnoPorTermino(dniBusqueda);
  };

  const handleEnviarReporte = async (e) => {
    e.preventDefault();
    if (!alumnoEncontrado || !cuotaSeleccionada) return;

    setEnviando(true);
    try {
      const montoEnviar =
        pais === 'VE'
          ? (cuotaSeleccionada.montoLocalCalculado ??
            equivalenciaBs?.montoVes ??
            cuotaSeleccionada.montoEsperado)
          : cuotaSeleccionada.montoEsperado;
      let payload;

      const telPagadorLimpio = telefonoPagador.trim();
      const docPagadorLimpio = documentoPagador.trim();
      const metodoFinal = metodoPago || (pais === 'AR' ? 'TRANSFERENCIA' : 'PAGO_MOVIL');
      const refFinal =
        referencia.trim() || (metodoFinal === 'EFECTIVO' ? `EFECTIVO-${Date.now().toString().slice(-6)}` : '');

      if (archivoComprobante) {
        const fd = new FormData();
        fd.append('archivo', archivoComprobante);
        fd.append('alumnoId', alumnoEncontrado.id);
        fd.append('cuotaId', cuotaSeleccionada.id);
        fd.append('montoDetectado', String(montoEnviar));
        fd.append('metodoPago', metodoFinal);
        if (refFinal) fd.append('numeroOperacionDetectado', refFinal);
        fd.append('remitenteDetectado', alumnoEncontrado.nombreCompleto);
        if (bancoOrigen) {
          fd.append('bancoOrigen', bancoOrigen);
          fd.append('textoComprobante', `Banco origen: ${bancoOrigen}`);
        }
        if (telPagadorLimpio) fd.append('telefonoPagador', telPagadorLimpio);
        if (docPagadorLimpio) fd.append('documentoPagador', docPagadorLimpio);
        payload = fd;
      } else {
        payload = {
          alumnoId: alumnoEncontrado.id,
          cuotaId: cuotaSeleccionada.id,
          montoDetectado: montoEnviar,
          metodoPago: metodoFinal,
          ...(refFinal ? { numeroOperacionDetectado: refFinal } : {}),
          remitenteDetectado: alumnoEncontrado.nombreCompleto,
          ...(bancoOrigen ? { bancoOrigen, textoComprobante: `Banco origen: ${bancoOrigen}` } : {}),
          ...(telPagadorLimpio ? { telefonoPagador: telPagadorLimpio } : {}),
          ...(docPagadorLimpio ? { documentoPagador: docPagadorLimpio } : {}),
        };
      }

      const res = await api.subirComprobantePublico(slugDojo, payload);
      setResultadoEnvio(res);
      setPaso(3);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'No se pudo enviar el reporte',
        message: err.message,
      });
    } finally {
      setEnviando(false);
    }
  };

  const reiniciar = () => {
    setPaso(1);
    setReferencia('');
    setBancoOrigen('');
    setArchivoComprobante(null);
    setTelefonoPagador('');
    setDocumentoPagador('');
    setResultadoEnvio(null);
    setAlumnoEncontrado(null);
    setCuotaSeleccionada(null);
    setDniBusqueda('');
  };

  return (
    <div className="min-h-screen bg-slate-100/80 py-5 px-3.5 sm:py-8">
      <div className="mx-auto w-full max-w-[430px] space-y-4">
        {/* Cabecera móvil del Dojo */}
        <div className="flex items-center gap-3 px-1">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0F172A] text-lg shadow-sm">
            🥋
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-slate-900 truncate">
              {dojoInfo.nombre}
            </h1>
            <p className="text-xs text-slate-500">
              Portal de pagos · {reg.bandera} {reg.nombre}
            </p>
          </div>
        </div>

        {/* Tarjeta principal móvil */}
        <div className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
          {paso === 1 && (
            <PasoIdentificacion
              dniBusqueda={dniBusqueda}
              onChangeDni={setDniBusqueda}
              buscando={buscandoAlumno}
              onBuscar={handleBuscarSubmit}
              alumnoEncontrado={alumnoEncontrado}
              cuotaSeleccionada={cuotaSeleccionada}
              equivalenciaBs={equivalenciaBs}
              dojoInfo={dojoInfo}
              reg={reg}
              pais={pais}
              moneda={moneda}
              onContinuar={() => setPaso(2)}
              onCambiarAlumno={() => {
                setAlumnoEncontrado(null);
                setCuotaSeleccionada(null);
                setDniBusqueda('');
              }}
            />
          )}

          {paso === 2 && alumnoEncontrado && cuotaSeleccionada && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPaso(1)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Volver</span>
                </button>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  Paso 2 de 2
                </span>
              </div>

              <DatosBancariosCard
                dojoInfo={dojoInfo}
                cuotaSeleccionada={cuotaSeleccionada}
                equivalenciaBs={equivalenciaBs}
                datosPm={datosPm}
                pais={pais}
                moneda={moneda}
              />

              <FormularioReportePago
                metodoPago={metodoPago || (pais === 'AR' ? 'TRANSFERENCIA' : 'PAGO_MOVIL')}
                onChangeMetodoPago={setMetodoPago}
                referencia={referencia}
                onChangeReferencia={setReferencia}
                bancoOrigen={bancoOrigen}
                onChangeBancoOrigen={setBancoOrigen}
                archivoComprobante={archivoComprobante}
                onChangeArchivo={setArchivoComprobante}
                telefonoPagador={telefonoPagador}
                onChangeTelefonoPagador={setTelefonoPagador}
                documentoPagador={documentoPagador}
                onChangeDocumentoPagador={setDocumentoPagador}
                reg={reg}
                pais={pais}
                enviando={enviando}
                onSubmit={handleEnviarReporte}
              />
            </div>
          )}

          {paso === 3 && resultadoEnvio && (
            <EstadoVerificacionLive
              pagoId={resultadoEnvio.comprobante?.id || resultadoEnvio.cuota?.id}
              metodoPago={metodoPago || (pais === 'AR' ? 'TRANSFERENCIA' : 'PAGO_MOVIL')}
              estadoInicial={
                resultadoEnvio.estadoVerificacion ||
                (resultadoEnvio.conciliadoAutomaticamente ? 'VERIFICADO' : 'EN_VERIFICACION')
              }
              dojoInfo={dojoInfo}
              alumno={alumnoEncontrado}
              cuota={cuotaSeleccionada}
              referencia={referencia}
              montoReportado={cuotaSeleccionada?.montoEsperado}
              pais={pais}
              moneda={moneda}
              onCorregirReferencia={() => {
                setResultadoEnvio(null);
                setReferencia('');
                setPaso(2);
              }}
              onVolverInicio={reiniciar}
            />
          )}
        </div>

        <p className="text-center text-[11px] text-slate-400">
          Pagos rápidos y seguros con <strong>TatamiPay</strong>
        </p>
      </div>
    </div>
  );
}
