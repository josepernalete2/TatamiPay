import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  Lock,
  Mail,
  MessageCircle,
  Play,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { CONTACTO_BETA } from '../utils/contactoBeta.js';

const BANCOS_COMPATIBLES = [
  '🇻🇪 Pago Móvil / BCV',
  '🇻🇪 BDV · Banesco · Mercantil',
  '🇻🇪 Zelle · Binance Pay',
  '🇦🇷 Mercado Pago',
  '🇦🇷 Alias · CBU · CVU',
  '🇦🇷 Galicia · Santander · BBVA',
];

const BENEFICIOS = [
  {
    titulo: 'Conciliación bancaria automática 24/7',
    descripcion:
      'Conecta tu Gmail en 1 clic y TatamiPay cruza cada Pago Móvil, transferencia bancaria, Zelle, Binance Pay o Mercado Pago al instante — incluso si paga un familiar con otro apellido.',
    Icon: Zap,
  },
  {
    titulo: 'Portal móvil en 10 segundos sin contraseñas',
    descripcion:
      'Comparte un único link por WhatsApp. El alumno ingresa su Cédula o DNI, ve el monto exacto (en Bs. a tasa BCV en Venezuela o en ARS en Argentina), copia tus datos en un toque y reporta su pago.',
    Icon: Smartphone,
  },
  {
    titulo: 'Control de morosidad y cobranza por WhatsApp',
    descripcion:
      'Visualiza quién está al día en el tatami, detecta referencias repetidas o montos incompletos, envía cobros prearmados por WhatsApp en 1 clic y exporta todo a Excel.',
    Icon: BarChart3,
  },
];

const INCLUIDO_PLAN = [
  'Alumnos y disciplinas ilimitadas (BJJ, MMA, Judo, Karate, Taekwondo, Boxeo)',
  'Modo dual Venezuela (Pago Móvil, tasa BCV automática, Zelle y Binance Pay) y Argentina (Mercado Pago, CBU/CVU/Alias en ARS)',
  'Reconocimiento inteligente de familiares pagadores (cédula, DNI, teléfono o titular alternativo)',
  'Portal web propio para alumnos (/pagar/tu-dojo) listo para WhatsApp sin apps ni contraseñas',
  'Alertas automáticas ante referencias duplicadas o montos diferentes al esperado',
  'Exportación contable a Excel / CSV y recordatorios de cobranza por WhatsApp en 1 clic',
];

export default function LandingPage() {
  const { usuario } = useAuth();

  const rutaPanelAutenticado =
    usuario?.rol === 'SUPERADMIN'
      ? '/superadmin'
      : usuario?.dojo?.slug
        ? `/admin/${usuario.dojo.slug}`
        : '/login';

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Navegación comercial */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0F172A]/95 text-white backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-sm font-black text-slate-950 shadow-sm">
              TP
            </div>
            <div>
              <span className="text-base font-extrabold tracking-tight text-white">TatamiPay</span>
              <span className="ml-2 hidden rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400 ring-1 ring-inset ring-slate-700 sm:inline-block">
                🇻🇪 Venezuela · 🇦🇷 Argentina
              </span>
            </div>
          </div>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-300 md:flex">
            <a href="#beneficios" className="transition hover:text-white">
              Cómo funciona
            </a>
            <a href="#precios" className="transition hover:text-white">
              Acceso Beta
            </a>
            <Link to="/demo" className="transition hover:text-emerald-400">
              Demo Beta
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            {usuario ? (
              <Link
                to={rutaPanelAutenticado}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-emerald-400"
              >
                <span>Ir a mi Panel</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/demo"
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700"
                >
                  <Play className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Ver Demo Beta</span>
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-emerald-400"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Iniciar Sesión</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section Oscuro #0F172A */}
      <section className="relative overflow-hidden bg-[#0F172A] pb-20 pt-16 text-white sm:pb-28 sm:pt-24">
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, rgba(16, 185, 129, 0.25), transparent 45%), radial-gradient(circle at 80% 30%, rgba(16, 185, 129, 0.14), transparent 40%)',
          }}
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3.5 py-1.5 text-xs font-semibold text-emerald-400 ring-1 ring-inset ring-emerald-500/25">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Software de cobranza para academias de BJJ · MMA · Judo · Karate · Taekwondo · Boxeo</span>
            </div>

            <h1 className="mt-6 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
              Deja de revisar comprobantes uno por uno.{' '}
              <span className="text-emerald-400">
                Concilia las cuotas de tu dojo automáticamente con tu banco.
              </span>
            </h1>

            <p className="mt-6 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Diseñado para academias en <strong>Venezuela</strong> (Pago Móvil, tasa BCV automática,
              bancos locales, Zelle y Binance Pay) y <strong>Argentina</strong> (Mercado Pago,
              Alias/CBU/CVU y pesos argentinos). Identifica cada pago al instante —incluso si paga un
              familiar— sin perder horas revisando capturas de WhatsApp.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              {usuario ? (
                <Link
                  to={rutaPanelAutenticado}
                  className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
                >
                  <span>Abrir Panel de mi Dojo</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <a
                  href={CONTACTO_BETA.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Solicitar acceso por WhatsApp</span>
                </a>
              )}

              <Link
                to="/demo"
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900/80 px-6 py-3.5 text-sm font-bold text-white transition hover:border-emerald-500/60 hover:bg-slate-800"
              >
                <Play className="h-4 w-4 text-emerald-400" />
                <span>Ver Demo Beta</span>
              </Link>
            </div>

            {/* Tira de Bancos y Billeteras VE + AR */}
            <div className="mt-10 border-t border-slate-800 pt-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Compatible con bancos, Pago Móvil y billeteras de Venezuela y Argentina
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {BANCOS_COMPATIBLES.map((banco) => (
                  <span
                    key={banco}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 ring-1 ring-inset ring-slate-800"
                  >
                    <Building2 className="h-3.5 w-3.5 text-emerald-400" />
                    {banco}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Tarjeta visual demostrativa de conciliación en vivo */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <p className="text-xs font-semibold text-emerald-400">Conciliación en vivo</p>
                  <p className="text-sm font-bold text-white">Dojo Multi-País · VE &amp; AR</p>
                </div>
                <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-400 ring-1 ring-inset ring-emerald-500/30">
                  Automático
                </span>
              </div>

              <div className="mt-4 space-y-3">
                <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>🇻🇪 Pago Móvil Banesco / 🇦🇷 Mercado Pago</span>
                    <span>Hace 3 seg</span>
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-white">
                    Transferencia bancaria acreditada
                  </p>
                  <p className="text-xs text-slate-400">
                    Ref. #849201 ·{' '}
                    <strong className="text-emerald-400">$30 USD (BCV) / $35.000 ARS</strong>
                  </p>
                </div>

                <div className="flex justify-center">
                  <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-emerald-300">
                    ↓ Cruce automático por referencia o familiar pagador
                  </span>
                </div>

                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-extrabold text-white">Alumno confirmado en segundos</p>
                      <p className="text-xs text-emerald-300">
                        Cuota marcada al día sin revisión manual
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-extrabold text-slate-950">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Al día
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between rounded-xl bg-slate-950/60 px-4 py-3 text-xs text-slate-300">
                <span>Cobranza del mes</span>
                <span className="font-bold text-emerald-400">100% trazable en Bs., USD y ARS</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sección 3 Beneficios Clave */}
      <section id="beneficios" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
            Diseñado para el tatami real
          </span>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Todo el control financiero de tu academia en un solo lugar
          </h2>
          <p className="mt-3 text-sm text-slate-600 sm:text-base">
            Dedicate a dar clases y formar atletas mientras TatamiPay ordena las transferencias y
            detecta quién falta abonar la cuota del mes.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {BENEFICIOS.map((b) => {
            const IconComp = b.Icon;
            return (
              <div
                key={b.titulo}
                className="rounded-3xl border border-slate-200 bg-slate-50/60 p-7 transition hover:border-emerald-500/40 hover:bg-white hover:shadow-lg"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F172A] text-emerald-400 shadow-sm">
                  <IconComp className="h-6 w-6" />
                </div>
                <h3 className="mt-5 text-lg font-bold text-slate-900">{b.titulo}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{b.descripcion}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Sección Acceso Beta por Invitación */}
      <section id="precios" className="border-t border-slate-200 bg-slate-50 py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <div className="text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
              Acceso Beta por invitación · Sin comisiones por transferencia
            </span>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Activa tu academia directamente con acompañamiento personalizado
            </h2>
          </div>

          <div className="mt-10 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
            <div className="grid lg:grid-cols-12">
              <div className="p-8 lg:col-span-7 sm:p-10">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Acceso Beta Privada</span>
                </div>
                <h3 className="mt-3 text-xl font-extrabold text-slate-900">
                  Configuración guiada 1 a 1 y conciliación automática lista en minutos
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  El dinero va directo del alumno a tu banco, Pago Móvil, Zelle, Binance Pay o
                  Mercado Pago. TatamiPay nunca retiene tus fondos ni cobra porcentaje sobre tus
                  cuotas.
                </p>

                <ul className="mt-6 space-y-3">
                  {INCLUIDO_PLAN.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col justify-center border-t border-slate-100 bg-[#0F172A] p-8 text-center text-white lg:col-span-5 lg:border-l lg:border-t-0 sm:p-10">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Fase Beta por invitación
                </p>
                <div className="mt-3">
                  <span className="text-3xl font-extrabold tracking-tight text-white">
                    Activación Directa
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  Escríbenos por WhatsApp, te activamos tu dojo con soporte personalizado y sin
                  límite de alumnos.
                </p>

                <div className="mt-7 space-y-3">
                  <a
                    href={CONTACTO_BETA.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3.5 text-sm font-extrabold text-slate-950 shadow-md transition hover:bg-emerald-400"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Solicitar acceso por WhatsApp</span>
                  </a>

                  <Link
                    to="/demo"
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 px-5 py-3 text-xs font-bold text-white transition hover:border-slate-500 hover:bg-slate-800"
                  >
                    <Play className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Ver Demo Beta interactiva</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer comercial */}
      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-slate-500 md:flex-row sm:px-6">
          <div className="flex flex-col items-center gap-1 md:items-start">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900">TatamiPay</span>
              <span>· Cobranza y Conciliación para Dojos en Venezuela y Argentina</span>
            </div>
            <p className="text-slate-500">
              Desarrollado por <strong className="text-slate-800">{CONTACTO_BETA.nombre}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <a
              href={CONTACTO_BETA.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-800 transition hover:bg-emerald-100"
            >
              <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
              <span>{CONTACTO_BETA.whatsappDisplay}</span>
            </a>

            <a
              href={CONTACTO_BETA.mailtoUrl}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-700 transition hover:text-emerald-600"
            >
              <Mail className="h-3.5 w-3.5 text-slate-400" />
              <span>{CONTACTO_BETA.email}</span>
            </a>

            <Link to="/login" className="font-semibold text-slate-700 hover:text-emerald-600">
              Iniciar Sesión
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
