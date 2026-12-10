import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Shield,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function LoginPage() {
  const { usuario, cargandoAuth, iniciarSesion } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [mostrarAccesosDemo, setMostrarAccesosDemo] = useState(false);

  if (!cargandoAuth && usuario) {
    const destino =
      usuario.rol === 'SUPERADMIN'
        ? '/superadmin'
        : `/admin/${usuario.dojo?.slug || 'mi-dojo'}`;
    return <Navigate to={destino} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setEnviando(true);

    try {
      const user = await iniciarSesion(email, password);
      showToast({
        type: 'success',
        title: `Sesión iniciada: ${user.nombre}`,
        description:
          user.rol === 'SUPERADMIN'
            ? 'Accediendo a la consola central de administración SaaS.'
            : `Accediendo al panel financiero de ${user.dojo?.nombre}.`,
        duration: 3500,
      });

      if (user.rol === 'SUPERADMIN') {
        navigate('/superadmin', { replace: true });
      } else {
        navigate(`/admin/${user.dojo?.slug || 'mi-dojo'}`, { replace: true });
      }
    } catch (err) {
      setErrorMsg(err.message || 'No pudimos validar tus credenciales.');
    } finally {
      setEnviando(false);
    }
  };

  const completarCredencialesDemo = (correoDemo, claveDemo) => {
    setEmail(correoDemo);
    setPassword(claveDemo);
    setErrorMsg('');
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#0F172A] px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Volver a la portada de TatamiPay</span>
        </Link>

        <div className="overflow-hidden rounded-3xl border border-slate-800 bg-white shadow-2xl">
          {/* Cabecera */}
          <div className="border-b border-slate-100 bg-slate-50/80 px-8 py-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-sm font-black text-emerald-400 shadow-sm">
                TP
              </div>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                  Ingresar a TatamiPay
                </h1>
                <p className="text-xs text-slate-500">
                  Panel de gestión financiera y conciliación para academias
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 px-8 py-7">
            {errorMsg && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu-dojo@academia.com.ar"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={mostrarPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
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

            <button
              type="submit"
              disabled={enviando}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {enviando ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verificando acceso...</span>
                </>
              ) : (
                <span>Iniciar Sesión</span>
              )}
            </button>
          </form>

          {/* Bloque discreto colapsable: Accesos rápidos de demostración */}
          <div className="border-t border-slate-100 bg-slate-50/70 px-8 py-4">
            <button
              type="button"
              onClick={() => setMostrarAccesosDemo((v) => !v)}
              className="flex w-full items-center justify-between text-xs font-semibold text-slate-500 transition hover:text-slate-800"
            >
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                <span>Accesos rápidos de demostración</span>
              </span>
              {mostrarAccesosDemo ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            {mostrarAccesosDemo && (
              <div className="mt-3 space-y-2 animate-fade-in">
                <button
                  type="button"
                  onClick={() => completarCredencialesDemo('dojo@tatamipay.com', 'Dojo123!')}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs transition hover:border-emerald-500 hover:bg-emerald-50/40"
                >
                  <div>
                    <p className="font-bold text-slate-900">Admin del Dojo (Mi Dojo Prueba)</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      dojo@tatamipay.com · Dojo123!
                    </p>
                  </div>
                  <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    Completar
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => completarCredencialesDemo('admin@tatamipay.com', 'Admin123!')}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs transition hover:border-slate-400 hover:bg-slate-50"
                >
                  <div>
                    <p className="flex items-center gap-1 font-bold text-slate-900">
                      <Shield className="h-3.5 w-3.5 text-slate-700" />
                      <span>SuperAdmin (Dueño del SaaS)</span>
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">
                      admin@tatamipay.com · Admin123!
                    </p>
                  </div>
                  <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-800">
                    Completar
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
