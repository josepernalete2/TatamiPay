import { FileUp, Loader2, ShieldCheck, UploadCloud } from 'lucide-react';

export default function FormularioReportePago({
  referencia,
  onChangeReferencia,
  bancoOrigen,
  onChangeBancoOrigen,
  archivoComprobante,
  onChangeArchivo,
  reg,
  pais,
  enviando,
  onSubmit,
}) {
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
