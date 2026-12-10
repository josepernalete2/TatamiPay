export const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(
  /\/+$/,
  ''
);

async function request(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {}),
  };

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      body:
        !isFormData && options.body && typeof options.body === 'object'
          ? JSON.stringify(options.body)
          : options.body,
    });
  } catch {
    throw new Error(
      `No se pudo conectar con el servidor backend en ${API_BASE_URL}. Verificá que Express esté corriendo.`
    );
  }

  const data = await response.json().catch(() => null);

  if (!response.ok || (data && data.ok === false)) {
    const errorMsg = data?.error || `Error HTTP ${response.status} al consultar ${endpoint}`;
    const err = new Error(errorMsg);
    err.status = response.status;
    err.payload = data;
    throw err;
  }

  return data;
}

export function resolverArchivoUrl(archivoUrl) {
  if (!archivoUrl) return null;
  if (/^https?:\/\//i.test(archivoUrl)) return archivoUrl;
  return `${API_BASE_URL}${archivoUrl.startsWith('/') ? '' : '/'}${archivoUrl}`;
}

export const api = {
  // Administración del Dojo
  obtenerDashboard(slugDojo = 'tauro', params = {}) {
    const qs = new URLSearchParams();
    if (params.mes) qs.set('mes', params.mes);
    if (params.anio) qs.set('anio', params.anio);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/dojos/${slugDojo}/dashboard${suffix}`);
  },

  obtenerMovimientos(slugDojo = 'tauro', params = {}) {
    const qs = new URLSearchParams();
    if (params.conciliado !== undefined) qs.set('conciliado', String(params.conciliado));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/dojos/${slugDojo}/movimientos${suffix}`);
  },

  ejecutarConciliacion(slugDojo = 'tauro') {
    return request(`/api/dojos/${slugDojo}/conciliar`, { method: 'POST' });
  },

  registrarPagoManual(slugDojo, alumnoId, payload = {}) {
    return request(`/api/dojos/${slugDojo}/alumnos/${alumnoId}/pago-manual`, {
      method: 'POST',
      body: payload,
    });
  },

  // CRUD Alumnos
  listarAlumnos(slugDojo = 'tauro', query = '') {
    const qs = query ? `?q=${encodeURIComponent(query)}` : '';
    return request(`/api/dojos/${slugDojo}/alumnos${qs}`);
  },

  crearAlumno(slugDojo, datosAlumno) {
    return request(`/api/dojos/${slugDojo}/alumnos`, {
      method: 'POST',
      body: datosAlumno,
    });
  },

  actualizarAlumno(slugDojo, alumnoId, datosAlumno) {
    return request(`/api/dojos/${slugDojo}/alumnos/${alumnoId}`, {
      method: 'PUT',
      body: datosAlumno,
    });
  },

  darDeBajaAlumno(slugDojo, alumnoId) {
    return request(`/api/dojos/${slugDojo}/alumnos/${alumnoId}`, {
      method: 'DELETE',
    });
  },

  // Simulador / Webhook de Correo Bancario
  simularCorreoBancario(slugDojo, payload) {
    return request(`/api/webhooks/email-banco/${slugDojo}`, {
      method: 'POST',
      body: payload,
    });
  },

  // Portal Público del Alumno
  obtenerInfoPublicaDojo(slugDojo = 'tauro') {
    return request(`/api/public/${slugDojo}/info`);
  },

  buscarAlumnoPorDniONombre(slugDojo, termino) {
    return request(`/api/public/${slugDojo}/buscar-alumno?q=${encodeURIComponent(termino)}`);
  },

  subirComprobantePublico(slugDojo, payloadOrFormData) {
    return request(`/api/public/${slugDojo}/subir-comprobante`, {
      method: 'POST',
      body: payloadOrFormData,
    });
  },
};

export default api;
