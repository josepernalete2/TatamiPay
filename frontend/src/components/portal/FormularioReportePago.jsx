import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileUp,
  Loader2,
  ShieldCheck,
  UploadCloud,
  Users,
} from 'lucide-react';

export default function FormularioReportePago({
  referencia,
  onChangeReferencia,
  bancoOrigen,
  onChangeBancoOrigen,
  archivoComprobante,
  onChangeArchivo,
  telefonoPagador = '',
  onChangeTelefonoPagador,
  documentoPagador = '',
  onChangeDocumentoPagador,
  reg,
  pais,
  enviando,
  onSubmit,
}) {
  const [mostrarFamiliar, setMostrarFamiliar] = useState(false);

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label className="mb-1.5 block text-xs font-bold text-slate-700">
          {pais === 'VE'
            ? 'Últimos 4 a 6 dígitos de referencia *'
            : 'Últimos 4 a 6 dígitos o N.° de operación *'}
        </label>
        <input
          type="text"
          required
          minLength={4}
          inputMode={pais === 'VE' ? 'numeric' : 'text'}
          value={referencia}
          onChange={(e) => onChangeReferencia(e.target.value)}
          placeholder={pais === 'VE' ? 'Ej: 849201' : 'Ej: 1203948'}
          className="w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3.5 font-mono text-base font-bold text-slate-900 tracking-wider focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
        />
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-bold text-slate-700">
          Banco o billetera desde donde pagaste *
        </label>
        <select
          required
          value={bancoOrigen}
          onChange={(e) => onChangeBancoOrigen(e.target.value)}
          className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-3 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
        >
          <option value="">{reg.textos.seleccionaBanco}</option>
          {reg.bancos.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-bold text-slate-700">
          Captura del comprobante <span className="font-normal text-slate-400">(opcional)</span>
        </label>
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-4 text-center transition hover:border-emerald-500 hover:bg-emerald-50/30">
          {archivoComprobante ? (
            <>
              <FileUp className="h-6 w-6 text-emerald-600" />
              <span className="mt-1 text-xs font-bold text-emerald-800 max-w-full truncate px-2">
                {archivoComprobante.name}
              </span>
              <span className="text-[11px] text-slate-500">{reg.textos.tocaCambiarImagen}</span>
            </>
          ) : (
            <>
              <UploadCloud className="h-6 w-6 text-emerald-600" />
              <span className="mt-1 text-xs font-bold text-slate-700">
                Subir foto o PDF del comprobante
              </span>
              <span className="text-[11px] text-slate-400">Opcional · Ayuda si hay algún reclamo</span>
            </>
          )}
          <input
            type="file"
            accept="image/*,application/pdf"
            onChange={(e) => onChangeArchivo(e.target.files?.[0] || null)}
            className="hidden"
          />
        </label>
      </div>

      {/* Desplegable discreto: ¿Pagó un familiar o desde otra cuenta? */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/60 overflow-hidden">
        <button
          type="button"
          onClick={() => setMostrarFamiliar((prev) => !prev)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-600 transition hover:bg-slate-100/80 hover:text-slate-900"
        >
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-slate-400" />
            <span>¿Pagó un familiar o desde otra cuenta?</span>
          </span>
          {mostrarFamiliar ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {mostrarFamiliar && (
          <div className="border-t border-slate-200/80 bg-white px-3.5 py-3 space-y-3">
            <p className="text-[11px] leading-relaxed text-slate-500">
              Opcional: si transfirió tu mamá, papá o pareja, estos datos ayudan a confirmar tu pago
              más rápido.
            </p>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                Teléfono del pagador <span className="font-normal text-slate-400">(opcional)</span>
              </label>
              <input
                type="tel"
                value={telefonoPagador}
                onChange={(e) => onChangeTelefonoPagador?.(e.target.value)}
                placeholder={pais === 'VE' ? 'Ej: 0412-1234567' : 'Ej: +54 9 11 1234-5678'}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                {pais === 'VE' ? 'Cédula / RIF del pagador' : 'DNI / CUIT del pagador'}{' '}
                <span className="font-normal text-slate-400">(opcional)</span>
              </label>
              <input
                type="text"
                value={documentoPagador}
                onChange={(e) => onChangeDocumentoPagador?.(e.target.value)}
                placeholder={pais === 'VE' ? 'Ej: V-18456789' : 'Ej: 28456123'}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={enviando}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-4 text-sm font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"
      >
        {enviando ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Enviando reporte...</span>
          </>
        ) : (
          <>
            <ShieldCheck className="h-4 w-4" />
            <span>Ya pagué — Verificar ahora</span>
          </>
        )}
      </button>
    </form>
  );
}
