import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, TrendingUp } from 'lucide-react';
import api from '../../services/api.js';

/**
 * Barra ligera de tasas oficiales BCV (exclusiva para dojos de Venezuela).
 */
export default function TasasBadgeBar() {
  const [tasas, setTasas] = useState([]);
  const [cargando, setCargando] = useState(true);

  const cargarTasas = useCallback(async () => {
    setCargando(true);
    try {
      const res = await api.obtenerTasas('VE');
      setTasas(res?.tasas || []);
    } catch {
      // Silencioso si hay error temporal de red
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarTasas();
  }, [cargarTasas]);

  const usdBcv = tasas.find((t) => t.codigo === 'USD_BCV');
  const eurBcv = tasas.find((t) => t.codigo === 'EUR_BCV');

  if (!cargando && !usdBcv && !eurBcv) return null;

  const fmtTasa = (val) =>
    Number(val).toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  return (
    <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span className="inline-flex items-center gap-1.5 font-bold text-emerald-900">
          <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
          Tasas BCV vigentes:
        </span>

        {usdBcv && (
          <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-slate-800 border border-emerald-200/80">
            <span className="text-slate-500">USD BCV:</span>
            <strong className="text-emerald-700">Bs. {fmtTasa(usdBcv.valor)}</strong>
          </span>
        )}

        {eurBcv && (
          <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-slate-800 border border-emerald-200/80">
            <span className="text-slate-500">EUR BCV:</span>
            <strong className="text-emerald-700">Bs. {fmtTasa(eurBcv.valor)}</strong>
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={cargarTasas}
        disabled={cargando}
        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-50 transition disabled:opacity-50"
      >
        <RefreshCw className={`h-3 w-3 ${cargando ? 'animate-spin' : ''}`} />
        <span>Refrescar</span>
      </button>
    </div>
  );
}
