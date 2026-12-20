import { AlertCircle, CheckCircle2, Loader2, Sparkles } from 'lucide-react';

export default function Step4Comprobar({
  probando,
  diagnostico,
  modoOnboardingObligatorio = false,
  onProbarConfiguracion,
  onIrAPaso,
}) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">
          {modoOnboardingObligatorio ? 'Activar mi Dojo' : 'Comprobar mi configuración'}
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Verificamos los requisitos obligatorios: nombre y enlace del dojo, método de pago
          principal y conexión de Gmail.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 text-center space-y-3">
        <button
          type="button"
          onClick={onProbarConfiguracion}
          disabled={probando}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-6 py-3 text-sm font-bold text-white shadow-sm transition disabled:opacity-60"
        >
          {probando ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Verificando configuración...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              {modoOnboardingObligatorio
                ? 'Finalizar configuración y entrar al panel'
                : 'Probar mi configuración'}
            </>
          )}
        </button>
        <p className="text-xs text-slate-500">
          Esta prueba tarda solo unos segundos y no modifica ningún pago.
        </p>
      </div>

      {diagnostico && (
        <div className="space-y-3">
          <div
            className={`rounded-2xl border p-4 text-sm font-semibold ${
              diagnostico.listoParaOperar
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            {diagnostico.resumenHumano}
          </div>

          <div className="space-y-2">
            {(diagnostico.checks || []).map((item) => {
              const pasoDestino =
                item.id === 'pais' || item.id === 'whatsapp'
                  ? 1
                  : item.id === 'datosBancarios'
                    ? 2
                    : 3;
              const esOpcional = item.obligatorio === false;

              return (
                <div
                  key={item.id}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 ${
                    item.ok
                      ? 'border-emerald-200 bg-white'
                      : esOpcional
                        ? 'border-slate-200 bg-slate-50/60'
                        : 'border-amber-200 bg-amber-50/40'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {item.ok ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle
                        className={`h-5 w-5 shrink-0 mt-0.5 ${
                          esOpcional ? 'text-slate-400' : 'text-amber-600'
                        }`}
                      />
                    )}
                    <div>
                      <p className="text-sm font-bold text-slate-900">{item.titulo}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{item.mensaje}</p>
                    </div>
                  </div>
                  {!item.ok && (
                    <button
                      type="button"
                      onClick={() => onIrAPaso(pasoDestino)}
                      className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      {esOpcional ? 'Configurar' : 'Completar'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
