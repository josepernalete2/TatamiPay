import { Link } from 'react-router-dom';
import { ArrowLeft, Lock, Mail, MessageCircle, Play, ShieldCheck } from 'lucide-react';
import { CONTACTO_BETA } from '../utils/contactoBeta.js';

export default function RegisterDojoPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0F172A] px-4 py-12">
      <div className="w-full max-w-md">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Volver a TatamiPay</span>
        </Link>

        <div className="overflow-hidden rounded-3xl border border-slate-800 bg-white shadow-2xl">
          <div className="border-b border-slate-100 bg-slate-50/80 px-8 py-6">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Fase Beta Privada</span>
            </div>
            <h1 className="mt-3 text-xl font-extrabold tracking-tight text-slate-900">
              Acceso Beta por Invitación
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Durante la fase Beta, cada academia se activa directamente junto a nuestro equipo para
              dejar lista tu cobranza automática en Venezuela o Argentina en pocos minutos.
            </p>
          </div>

          <div className="space-y-3 px-8 py-7">
            <a
              href={CONTACTO_BETA.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Solicitar acceso por WhatsApp</span>
            </a>

            <Link
              to="/demo"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 transition hover:bg-slate-50"
            >
              <Play className="h-4 w-4 text-emerald-600" />
              <span>Ver Demo Beta</span>
            </Link>

            <Link
              to="/login"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
            >
              <Lock className="h-3.5 w-3.5 text-slate-500" />
              <span>Ya tengo cuenta — Iniciar Sesión</span>
            </Link>

            <div className="pt-3 border-t border-slate-100 text-center text-[11px] text-slate-500">
              <p>
                Contacto directo: <strong className="text-slate-700">{CONTACTO_BETA.nombre}</strong>
              </p>
              <a
                href={CONTACTO_BETA.mailtoUrl}
                className="mt-1 inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
              >
                <Mail className="h-3 w-3" />
                <span>{CONTACTO_BETA.email}</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
