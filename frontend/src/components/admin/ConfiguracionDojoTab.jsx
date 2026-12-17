import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2, Save } from 'lucide-react';
import api from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import {
  REGIONAL_CONFIG,
  bancoPerteneceAPais,
  formatearResumenPagoMovil,
  getRegionalConfig,
  parseDatosPagoMovil,
  serializeDatosPagoMovil,
} from '../../utils/regionalConfig.js';
import Step1DojoInfo from './onboarding/Step1DojoInfo.jsx';
import Step2DatosPago from './onboarding/Step2DatosPago.jsx';
import Step3VerificacionAuto from './onboarding/Step3VerificacionAuto.jsx';
import Step4Comprobar from './onboarding/Step4Comprobar.jsx';

const PASOS = [
  { num: 1, titulo: 'Tu Dojo' },
  { num: 2, titulo: 'Dónde cobrás' },
  { num: 3, titulo: 'Verificación' },
  { num: 4, titulo: 'Comprobar' },
];

export default function ConfiguracionDojoTab({
  dojo,
  slugDojo,
  estadoAutomatizacion,
  pasoInicial = 1,
  onConfigActualizada,
}) {
  const { showToast } = useToast();
  const [paso, setPaso] = useState(pasoInicial);
  const [guardando, setGuardando] = useState(false);
  const [probando, setProbando] = useState(false);
  const [diagnostico, setDiagnostico] = useState(null);

  const [form, setForm] = useState({
    pais: 'VE',
    moneda: 'USD',
    nombre: '',
    nombreEncargado: '',
    telefonoWhatsapp: '',
    cuotaMensualBase: '30',
    diaVencimientoDefault: '10',
    bancoPrincipal: REGIONAL_CONFIG.VE.bancos[0],
    aliasCbu: '',
    cbuCvu: '',
    pmBanco: REGIONAL_CONFIG.VE.bancos[1],
    pmTelefono: '',
    pmCedulaRif: '',
    pmZelleEmail: '',
    tasaBcv: '',
    tasaEuro: '',
    emailReceptor: '',
  });

  useEffect(() => {
    setPaso(pasoInicial);
  }, [pasoInicial]);

  useEffect(() => {
    if (!dojo) return;
    const p = dojo.pais === 'AR' ? 'AR' : 'VE';
    const reg = getRegionalConfig(p);
    const pm = parseDatosPagoMovil(dojo.datosPagoMovil, dojo.pagoMovilBanco || reg.bancos[1]);

    const bancoValido = bancoPerteneceAPais(dojo.bancoPrincipal, p)
      ? dojo.bancoPrincipal
      : reg.bancos[0];
    const pmBancoValido = bancoPerteneceAPais(dojo.pagoMovilBanco || pm.banco, 'VE')
      ? dojo.pagoMovilBanco || pm.banco
      : REGIONAL_CONFIG.VE.bancos[1];

    setForm({
      pais: p,
      moneda: dojo.moneda || reg.monedaDefault,
      nombre: dojo.nombre || '',
      nombreEncargado: dojo.nombreEncargado || '',
      telefonoWhatsapp: dojo.telefonoWhatsapp || '',
      cuotaMensualBase: String(dojo.cuotaMensualBase ?? (p === 'AR' ? '35000' : '30')),
      diaVencimientoDefault: String(dojo.diaVencimientoDefault ?? '10'),
      bancoPrincipal: bancoValido,
      aliasCbu: p === 'AR' ? dojo.aliasCbu || '' : '',
      cbuCvu: p === 'AR' ? dojo.cbuCvu || '' : '',
      pmBanco: pmBancoValido,
      pmTelefono: p === 'VE' ? dojo.pagoMovilTelefono || pm.telefono || '' : '',
      pmCedulaRif: p === 'VE' ? dojo.pagoMovilCedula || pm.cedulaRif || '' : '',
      pmZelleEmail: p === 'VE' ? pm.zelleEmail || '' : '',
      tasaBcv: p === 'VE' && dojo.tasaBcv ? String(dojo.tasaBcv) : '',
      tasaEuro: p === 'VE' && dojo.tasaEuro ? String(dojo.tasaEuro) : '',
      emailReceptor: dojo.emailReceptor || '',
    });
  }, [dojo]);

  const handleFieldChange = (campo, valor) => {
    setForm((prev) => ({ ...prev, [campo]: valor }));
  };

  const handleCambiarPais = (nuevoPais) => {
    const reg = getRegionalConfig(nuevoPais);
    setForm((prev) => ({
      ...prev,
      pais: nuevoPais,
      moneda: reg.monedaDefault,
      bancoPrincipal: bancoPerteneceAPais(prev.bancoPrincipal, nuevoPais)
        ? prev.bancoPrincipal
        : reg.bancos[0],
      aliasCbu: nuevoPais === 'AR' ? prev.aliasCbu : '',
      cbuCvu: nuevoPais === 'AR' ? prev.cbuCvu : '',
      pmBanco: nuevoPais === 'VE' ? REGIONAL_CONFIG.VE.bancos[1] : prev.pmBanco,
      pmTelefono: nuevoPais === 'VE' ? prev.pmTelefono : '',
      pmCedulaRif: nuevoPais === 'VE' ? prev.pmCedulaRif : '',
      tasaBcv: nuevoPais === 'VE' ? prev.tasaBcv : '',
      tasaEuro: nuevoPais === 'VE' ? prev.tasaEuro : '',
      cuotaMensualBase:
        nuevoPais === 'AR' && Number(prev.cuotaMensualBase) < 1000
          ? '35000'
          : nuevoPais === 'VE' && Number(prev.cuotaMensualBase) > 1000
            ? '30'
            : prev.cuotaMensualBase,
    }));
  };

  const guardarCambios = async ({ silencioso = false } = {}) => {
    setGuardando(true);
    try {
      const reg = getRegionalConfig(form.pais);
      const datosPmObj =
        form.pais === 'VE'
          ? {
              banco: form.pmBanco,
              telefono: form.pmTelefono.trim(),
              cedulaRif: form.pmCedulaRif.trim().toUpperCase(),
              zelleEmail: form.pmZelleEmail.trim(),
              metodosHabilitados: REGIONAL_CONFIG.VE.metodosPago,
            }
          : null;

      const aliasFinal =
        form.pais === 'VE'
          ? form.aliasCbu.trim() || formatearResumenPagoMovil(datosPmObj)
          : form.aliasCbu.trim().toUpperCase();

      const payload = {
        pais: form.pais,
        moneda: form.moneda,
        nombre: form.nombre.trim(),
        nombreEncargado: form.nombreEncargado.trim() || null,
        telefonoWhatsapp: form.telefonoWhatsapp.trim() || null,
        cuotaMensualBase: Number(form.cuotaMensualBase) || (form.pais === 'AR' ? 35000 : 30),
        diaVencimientoDefault: Number(form.diaVencimientoDefault) || 10,
        bancoPrincipal: form.bancoPrincipal,
        identificadorFiscalLabel: reg.identificadorFiscalLabel,
        datosTransferenciaLabel: reg.datosTransferenciaLabel,
        aliasCbu: aliasFinal,
        cbuCvu: form.cbuCvu.trim(),
        datosPagoMovil: form.pais === 'VE' ? serializeDatosPagoMovil(datosPmObj) : null,
        pagoMovilBanco: form.pais === 'VE' ? form.pmBanco : null,
        pagoMovilTelefono: form.pais === 'VE' ? form.pmTelefono.trim() || null : null,
        pagoMovilCedula: form.pais === 'VE' ? form.pmCedulaRif.trim().toUpperCase() || null : null,
        tasaBcv: form.pais === 'VE' && form.tasaBcv ? Number(form.tasaBcv) : null,
        tasaEuro: form.pais === 'VE' && form.tasaEuro ? Number(form.tasaEuro) : null,
      };

      if (form.emailReceptor.trim()) {
        payload.emailReceptor = form.emailReceptor.trim().toLowerCase();
      }

      await api.actualizarConfiguracionDojo(slugDojo, payload);

      if (!silencioso) {
        showToast({
          type: 'success',
          title: 'Cambios guardados',
          message: 'La configuración de tu dojo se actualizó correctamente.',
        });
      }
      await onConfigActualizada?.();
      return true;
    } catch (err) {
      showToast({ type: 'error', title: 'No se pudo guardar', message: err.message });
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const handleSiguiente = async () => {
    const ok = await guardarCambios({ silencioso: true });
    if (ok && paso < 4) setPaso(paso + 1);
  };

  const handleProbarConfiguracion = async () => {
    setProbando(true);
    try {
      await guardarCambios({ silencioso: true });
      const res = await api.probarConexionConfiguracion(slugDojo);
      setDiagnostico(res);
      showToast({
        type: res.listoParaOperar ? 'success' : 'info',
        title: res.listoParaOperar ? '¡Configuración lista!' : 'Revisá los pasos pendientes',
        message: res.resumenHumano,
      });
      await onConfigActualizada?.();
    } catch (err) {
      showToast({ type: 'error', title: 'No se pudo completar la prueba', message: err.message });
    } finally {
      setProbando(false);
    }
  };

  const regActual = getRegionalConfig(form.pais);
  const pasosDinamicos = [
    { num: 1, titulo: 'Tu Dojo' },
    { num: 2, titulo: regActual.textos.pasoDondeCobras },
    { num: 3, titulo: 'Verificación' },
    { num: 4, titulo: 'Comprobar' },
  ];
  const porcentajeProgreso = Math.round((paso / pasosDinamicos.length) * 100);

  return (
    <div className="max-w-3xl space-y-5">
      {/* Barra de progreso visual del Asistente de 4 pasos */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between text-xs font-bold text-slate-600">
          <span>
            Paso {paso} de {pasosDinamicos.length}
          </span>
          <span className="text-emerald-700">{porcentajeProgreso}% completado</span>
        </div>

        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${porcentajeProgreso}%` }}
          />
        </div>

        <div className="grid grid-cols-4 gap-2 pt-1">
          {pasosDinamicos.map((p) => {
            const completado = p.num < paso;
            const actual = p.num === paso;
            return (
              <button
                key={p.num}
                type="button"
                onClick={() => setPaso(p.num)}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition ${
                  actual
                    ? 'bg-slate-900 text-white'
                    : completado
                      ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
                }`}
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-black">
                  {completado ? <Check className="h-3.5 w-3.5" /> : p.num}
                </span>
                <span className="hidden sm:inline truncate">{p.titulo}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Contenido del paso activo */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        {paso === 1 && (
          <Step1DojoInfo
            form={form}
            onChange={handleFieldChange}
            onCambiarPais={handleCambiarPais}
          />
        )}

        {paso === 2 && <Step2DatosPago form={form} onChange={handleFieldChange} />}

        {paso === 3 && (
          <Step3VerificacionAuto
            dojo={dojo}
            form={form}
            slugDojo={slugDojo}
            correoReceptorTatamiPay={
              estadoAutomatizacion?.correoMaestro
                ? estadoAutomatizacion.correoMaestro.replace('@', `+${slugDojo}@`)
                : `pagos+${slugDojo}@tatamipay.app`
            }
            onChange={handleFieldChange}
            onConfigActualizada={onConfigActualizada}
          />
        )}

        {paso === 4 && (
          <Step4Comprobar
            probando={probando}
            diagnostico={diagnostico}
            onProbarConfiguracion={handleProbarConfiguracion}
            onIrAPaso={(numPaso) => setPaso(numPaso)}
          />
        )}

        {/* Navegación inferior del Asistente */}
        <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={paso === 1 || guardando}
            onClick={() => setPaso((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Anterior
          </button>

          <div className="flex items-center gap-2">
            {paso < 4 && (
              <button
                type="button"
                disabled={guardando}
                onClick={() => guardarCambios()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                Guardar
              </button>
            )}

            {paso < 4 ? (
              <button
                type="button"
                disabled={guardando}
                onClick={handleSiguiente}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {guardando ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <>
                    Guardar y seguir
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={probando}
                onClick={handleProbarConfiguracion}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {probando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Volver a comprobar'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
