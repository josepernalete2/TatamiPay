import { useState } from 'react';
import { Calendar, Edit3, Mail, Phone, Search, Trash2, UserPlus, Users } from 'lucide-react';
import { ESTADOS_CUOTA_UI, formatearDocumento, obtenerPresetPais } from '../../utils/formatters.js';

export default function AlumnosCrudTab({
  alumnos,
  dojo,
  diaVencimientoDefault,
  onNuevoAlumno,
  onEditarAlumno,
  onDarDeBajaAlumno,
}) {
  const [busqueda, setBusqueda] = useState('');
  const preset = obtenerPresetPais(dojo?.pais || 'VE');
  const docCorto = dojo?.identificadorFiscalLabel || preset.documentoCorto;

  const filtrados = alumnos.filter((al) => {
    if (!busqueda.trim()) return true;
    const q = busqueda.toLowerCase();
    return (
      al.nombreCompleto.toLowerCase().includes(q) ||
      al.dni.includes(q.replace(/\D/g, '') || '__') ||
      (al.titularesAlternativos || []).some((t) => t.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-5">
      {/* Encabezado explicativo del módulo */}
      <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">Mis Alumnos</h2>
        <p className="mt-0.5 text-sm text-slate-600">
          Cargá tus alumnos y agregá &apos;Pagadores Alternativos&apos; (ej. mamá, papá o pareja) si
          otra persona suele transferir por ellos.
        </p>
      </div>

      {/* Barra superior CRUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative min-w-[260px] max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder={`Buscar por alumno, ${docCorto} o familiar que transfiere...`}
            className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2 pl-10 pr-3.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        <button
          type="button"
          onClick={onNuevoAlumno}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
        >
          <UserPlus className="h-4 w-4 text-emerald-400" />
          <span>Cargar Nuevo Alumno</span>
        </button>
      </div>

      {/* Grilla de tarjetas de alumnos */}
      <div className="grid gap-4 md:grid-cols-2">
        {filtrados.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            No se encontraron alumnos con ese criterio de búsqueda.
          </div>
        ) : (
          filtrados.map((alumno) => {
            const estadoCuota = alumno.cuotaActual?.estado;
            const estadoCfg = estadoCuota ? ESTADOS_CUOTA_UI[estadoCuota] : null;

            return (
              <div
                key={alumno.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{alumno.nombreCompleto}</h3>
                      <p className="mt-0.5 text-xs font-medium text-slate-500">
                        {docCorto}: {formatearDocumento(alumno.dni)}
                      </p>
                    </div>
                    {estadoCfg && (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${estadoCfg.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${estadoCfg.dotClass}`} />
                        {estadoCfg.label}
                      </span>
                    )}
                  </div>

                  <div className="mt-3.5 grid grid-cols-1 gap-1.5 text-xs text-slate-600 sm:grid-cols-2">
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      {alumno.telefono}
                    </span>
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      {alumno.email}
                    </span>
                    <span className="inline-flex items-center gap-1.5 sm:col-span-2">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      Vencimiento mensual: día{' '}
                      <strong>{alumno.diaVencimientoPersonal ?? diaVencimientoDefault}</strong>
                      {alumno.diaVencimientoPersonal ? ' (personalizado)' : ' (estándar del dojo)'}
                    </span>
                  </div>

                  {/* Chips de Pagadores Alternativos */}
                  <div className="mt-4 rounded-xl bg-slate-50 p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <Users className="h-3.5 w-3.5 text-emerald-600" />
                      Pagadores Alternativos (Mamá, Papá, Pareja o {docCorto})
                    </p>
                    {alumno.titularesAlternativos?.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {alumno.titularesAlternativos.map((t, idx) => (
                          <span
                            key={idx}
                            className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-inset ring-slate-200"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-xs text-slate-400">
                        Sin familiares cargados (transfiere desde su propia cuenta).
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => onEditarAlumno(alumno)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Editar / Agregar pagador</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDarDeBajaAlumno(alumno)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100/70"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Dar de baja</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
