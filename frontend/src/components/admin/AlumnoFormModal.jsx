import { useEffect, useState } from 'react';
import { Loader2, Plus, UserPlus, Users, X } from 'lucide-react';
import { obtenerPresetPais } from '../../utils/formatters.js';

export default function AlumnoFormModal({
  isOpen,
  onClose,
  alumnoEditar,
  dojo,
  diaVencimientoDefault = 10,
  onGuardar,
}) {
  const preset = obtenerPresetPais(dojo?.pais || 'VE');
  const labelDocumento = dojo?.identificadorFiscalLabel || preset.identificadorFiscalLabel;

  const [nombreCompleto, setNombreCompleto] = useState('');
  const [dni, setDni] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [diaVencimientoPersonal, setDiaVencimientoPersonal] = useState('');
  const [titularesAlternativos, setTitularesAlternativos] = useState([]);
  const [inputTitular, setInputTitular] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [errorForm, setErrorForm] = useState(null);

  useEffect(() => {
    if (alumnoEditar) {
      setNombreCompleto(alumnoEditar.nombreCompleto || '');
      setDni(alumnoEditar.dni || '');
      setTelefono(alumnoEditar.telefono || '');
      setEmail(alumnoEditar.email || '');
      setDiaVencimientoPersonal(
        alumnoEditar.diaVencimientoPersonal !== null &&
          alumnoEditar.diaVencimientoPersonal !== undefined
          ? String(alumnoEditar.diaVencimientoPersonal)
          : ''
      );
      setTitularesAlternativos(
        Array.isArray(alumnoEditar.titularesAlternativos)
          ? alumnoEditar.titularesAlternativos
          : []
      );
    } else {
      setNombreCompleto('');
      setDni('');
      setTelefono(`${preset.prefijoTelefono} `);
      setEmail('');
      setDiaVencimientoPersonal('');
      setTitularesAlternativos([]);
    }
    setInputTitular('');
    setErrorForm(null);
  }, [alumnoEditar, isOpen, preset.prefijoTelefono]);

  if (!isOpen) return null;

  const agregarChipTitular = () => {
    const limpio = inputTitular.trim().replace(/,+$/, '').trim();
    if (!limpio) return;
    if (!titularesAlternativos.includes(limpio)) {
      setTitularesAlternativos((prev) => [...prev, limpio]);
    }
    setInputTitular('');
  };

  const handleKeyDownChip = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      agregarChipTitular();
    } else if (e.key === 'Backspace' && !inputTitular && titularesAlternativos.length > 0) {
      setTitularesAlternativos((prev) => prev.slice(0, -1));
    }
  };

  const quitarChipTitular = (valor) => {
    setTitularesAlternativos((prev) => prev.filter((t) => t !== valor));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const listaFinalTitulares = [...titularesAlternativos];
    if (inputTitular.trim()) {
      const extra = inputTitular.trim();
      if (!listaFinalTitulares.includes(extra)) {
        listaFinalTitulares.push(extra);
      }
    }

    setGuardando(true);
    setErrorForm(null);
    try {
      await onGuardar({
        nombreCompleto: nombreCompleto.trim(),
        dni: dni.trim(),
        telefono: telefono.trim(),
        email: email.trim(),
        diaVencimientoPersonal:
          diaVencimientoPersonal === '' ? null : Number.parseInt(diaVencimientoPersonal, 10),
        titularesAlternativos: listaFinalTitulares,
      });
      onClose();
    } catch (err) {
      setErrorForm(err?.message || 'No se pudo guardar el alumno. Revisá los datos ingresados.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fade-in">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#0F172A] px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">
                {alumnoEditar ? 'Editar Alumno' : 'Cargar Nuevo Alumno'}
              </h3>
              <p className="text-xs text-slate-400">
                Registrá sus datos y familiares pagadores para conciliación automática
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-6">
          {errorForm && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {errorForm}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nombre y Apellido completo *
              </label>
              <input
                type="text"
                required
                value={nombreCompleto}
                onChange={(e) => setNombreCompleto(e.target.value)}
                placeholder="Ej: Carlos Eduardo Rivas"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {labelDocumento} *
              </label>
              <input
                type="text"
                required
                value={dni}
                onChange={(e) => setDni(e.target.value)}
                placeholder={preset.placeholderDocumento}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                WhatsApp / Teléfono *
              </label>
              <input
                type="text"
                required
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder={preset.placeholderTelefono}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Correo electrónico *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alumno@correo.com"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Día de vencimiento (opcional)
              </label>
              <input
                type="number"
                min={1}
                max={28}
                value={diaVencimientoPersonal}
                onChange={(e) => setDiaVencimientoPersonal(e.target.value)}
                placeholder={`Por defecto del dojo: día ${diaVencimientoDefault}`}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          {/* Campo dinámico de Chips: Pagadores Alternativos */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-emerald-600" />
              <label className="text-xs font-bold text-slate-800">
                Pagadores Alternativos (Mamá, Papá, Pareja o {labelDocumento})
              </label>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Si otra persona suele transferir o hacer Pago Móvil / Zelle por este alumno, anotá su
              nombre o documento acá para que el sistema reconozca el pago solo.
            </p>

            {titularesAlternativos.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {titularesAlternativos.map((titular) => (
                  <span
                    key={titular}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100/80 px-2.5 py-1 text-xs font-semibold text-emerald-900 ring-1 ring-inset ring-emerald-600/20"
                  >
                    <span>{titular}</span>
                    <button
                      type="button"
                      onClick={() => quitarChipTitular(titular)}
                      className="rounded-full p-0.5 text-emerald-700 hover:bg-emerald-200"
                      aria-label={`Quitar ${titular}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={inputTitular}
                onChange={(e) => setInputTitular(e.target.value)}
                onKeyDown={handleKeyDownChip}
                placeholder={preset.placeholderPagadorAlt}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              <button
                type="button"
                onClick={agregarChipTitular}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agregar</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={guardando}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{alumnoEditar ? 'Guardar cambios' : 'Crear alumno'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
