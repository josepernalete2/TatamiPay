import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { REGIONAL_CONFIG } from '../utils/regionalConfig.js';

export default function RegisterDojoPage() {
  const { registrarDojo } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [pais, setPais] = useState('VE');
  const [moneda, setMoneda] = useState('USD');
  const [nombreDojo, setNombreDojo] = useState('');
  const [cuotaMensualBase, setCuotaMensualBase] = useState('30');
  const [telefonoWhatsapp, setTelefonoWhatsapp] = useState('');
  const [nombreAdmin, setNombreAdmin] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);

  const [enviando, setEnviando] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const handleCambioPais = (nuevoPais) => {
    setPais(nuevoPais);
    if (nuevoPais === 'AR') {
      setMoneda('ARS');
      setCuotaMensualBase('35000');
    } else {
      setMoneda('USD');
      setCuotaMensualBase('30');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg(null);
    setEnviando(true);
    try {
      const res = await registrarDojo({
        pais,
        moneda,
        nombreDojo: nombreDojo.trim(),
        cuotaMensualBase: Number(cuotaMensualBase),
        telefonoWhatsapp: telefonoWhatsapp.trim() || null,
        nombreAdmin: nombreAdmin.trim(),
        email: email.trim().toLowerCase(),
        password,
      });

      showToast({
        type: 'success',
        title: '¡Tu dojo está listo!',
        message: res.mensaje,
      });

      const slug = res.usuario?.dojo?.slug;
      navigate(slug ? `/admin/${slug}` : '/admin', { replace: true });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0F172A] px-4 py-10">
      <div className="w-full max-w-lg">
        <Link
          to="/"
          className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Volver a TatamiPay</span>
        </Link>

        <div className="overflow-hidden rounded-3xl border border-slate-800 bg-white shadow-2xl">
          <div className="border-b border-slate-100 bg-slate-50/80 px-7 py-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-base font-black text-slate-950 shadow-sm">
                🥋
              </div>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                  Registrá tu Dojo gratis
                </h1>
                <p className="text-xs text-slate-500">
                  Creá tu cuenta en 1 minuto y automatizá el control de solvencia.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 px-7 py-6">
            {errorMsg && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Selector País */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                ¿En qué país está tu academia?
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {['VE', 'AR'].map((code) => {
                  const cfg = REGIONAL_CONFIG[code];
                  const sel = pais === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleCambioPais(code)}
                      className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition ${
                        sel
                          ? 'border-emerald-600 bg-emerald-50/80 ring-1 ring-emerald-600'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-xl">{cfg.bandera}</span>
                      <div>
                        <p className="text-xs font-extrabold text-slate-900">{cfg.nombre}</p>
                        <p className="text-[10px] text-slate-500">
                          {code === 'VE' ? 'Pago Móvil · USD/Bs' : 'Alias/CBU · ARS'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nombre de tu Dojo / Academia *
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={nombreDojo}
                    onChange={(e) => setNombreDojo(e.target.value)}
                    placeholder="Ej: Dojo Dragón BJJ"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Cuota mensual ({moneda}) *
                </label>
                <input
                  type="number"
                  step="any"
                  min="1"
                  required
                  value={cuotaMensualBase}
                  onChange={(e) => setCuotaMensualBase(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tu WhatsApp (opcional)
                </label>
                <div className="relative">
                  <MessageCircle className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={telefonoWhatsapp}
                    onChange={(e) => setTelefonoWhatsapp(e.target.value)}
                    placeholder={pais === 'VE' ? '+58 414 1234567' : '+54 9 11 1234-5678'}
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tu nombre completo *
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={nombreAdmin}
                    onChange={(e) => setNombreAdmin(e.target.value)}
                    placeholder="Sensei / Administrador"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Correo electrónico (donde recibís avisos del banco) *
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tudojo@gmail.com"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Contraseña para entrar a TatamiPay *
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={mostrarPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-10 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    tabIndex={-1}
                  >
                    {mostrarPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={enviando}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {enviando ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Creando tu Dojo...</span>
                </>
              ) : (
                <span>Crear mi Dojo y entrar al panel</span>
              )}
            </button>

            <p className="text-center text-xs text-slate-500">
              ¿Ya tenés cuenta?{' '}
              <Link to="/login" className="font-bold text-emerald-700 hover:underline">
                Iniciá sesión
              </Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
