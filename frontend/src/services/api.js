export const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(
  /\/+$/,
  ''
);

export const TOKEN_STORAGE_KEY = 'tatamipay_auth_token';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignorar errores de almacenamiento restringido
  }
}

async function request(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  const isFormData = options.body instanceof FormData;
  const token = getStoredToken();

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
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
      `No se pudo conectar con el servidor de TatamiPay (${API_BASE_URL}). Verificá que el backend esté activo.`
    );
  }

  const data = await response.json().catch(() => null);

  if (!response.ok || (data && data.ok === false)) {
    // Si un endpoint protegido devuelve 401 (sesión inválida/expirada), limpiar token y redirigir a /login
    if (
      response.status === 401 &&
      !endpoint.startsWith('/api/auth/login') &&
      !endpoint.startsWith('/api/auth/me')
    ) {
      setStoredToken(null);
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
        window.location.assign('/login');
      }
    }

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
  // Autenticación JWT y Auto-registro de Dojo
  login(email, password) {
    return request('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
  },

  registrarDojo(payload) {
    return request('/api/auth/register-dojo', {
      method: 'POST',
      body: payload,
    });
  },

  obtenerSesionActual() {
    return request('/api/auth/me');
  },

  cambiarPassword(passwordActual, passwordNueva) {
    return request('/api/auth/change-password', {
      method: 'POST',
      body: { passwordActual, passwordNueva },
    });
  },

  cambiarEmail(passwordActual, emailNuevo) {
    return request('/api/auth/change-email', {
      method: 'POST',
      body: { passwordActual, emailNuevo },
    });
  },

  // SuperAdmin Multi-Dojo
  superadminListarDojos() {
    return request('/api/superadmin/dojos');
  },

  superadminCrearDojo(payload) {
    return request('/api/superadmin/dojos', {
      method: 'POST',
      body: payload,
    });
  },

  superadminEditarDojo(dojoId, payload) {
    return request(`/api/superadmin/dojos/${dojoId}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  superadminCambiarEstadoDojo(dojoId, activo) {
    return request(`/api/superadmin/dojos/${dojoId}/estado`, {
      method: 'PATCH',
      body: { activo },
    });
  },

  superadminResetPasswordDojo(dojoId, nuevaPassword = '') {
    return request(`/api/superadmin/dojos/${dojoId}/reset-password`, {
      method: 'POST',
      body: { nuevaPassword },
    });
  },

  // Administración del Dojo
  obtenerDashboard(slugDojo = 'tauro', params = {}) {
    const qs = new URLSearchParams();
    if (params.mes) qs.set('mes', params.mes);
    if (params.anio) qs.set('anio', params.anio);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/dojos/${slugDojo}/dashboard${suffix}`);
  },

  obtenerDashboardResumen(slugDojo = 'tauro', params = {}) {
    const qs = new URLSearchParams();
    if (params.mes) qs.set('mes', params.mes);
    if (params.anio) qs.set('anio', params.anio);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/dojos/${slugDojo}/dashboard/resumen${suffix}`);
  },

  aprobarPago(slugDojo, pagoId, observaciones = '') {
    return request(`/api/dojos/${slugDojo}/pagos/${pagoId}/aprobar`, {
      method: 'POST',
      body: { observaciones },
    });
  },

  rechazarPago(slugDojo, pagoId, motivoRechazo = '') {
    return request(`/api/dojos/${slugDojo}/pagos/${pagoId}/rechazar`, {
      method: 'POST',
      body: { motivoRechazo },
    });
  },

  actualizarConfiguracionDojo(slugDojo, payload) {
    return request(`/api/dojos/${slugDojo}/config`, {
      method: 'PATCH',
      body: payload,
    });
  },

  probarConexionConfiguracion(slugDojo, payload = {}) {
    return request(`/api/dojos/${slugDojo}/configuracion/probar-conexion`, {
      method: 'POST',
      body: payload,
    });
  },

  // Conexión en 1 clic con Google OAuth 2.0 + Gmail API
  getGmailAuthUrl(slugDojo) {
    const qs = slugDojo ? `?slugDojo=${encodeURIComponent(slugDojo)}` : '';
    return request(`/api/dojos/gmail/auth-url${qs}`);
  },

  desconectarGmail(slugDojo) {
    return request('/api/dojos/gmail/desconectar', {
      method: 'POST',
      body: slugDojo ? { slugDojo } : {},
    });
  },

  sincronizarGmailAhora(slugDojo) {
    return request('/api/dojos/gmail/sincronizar-ahora', {
      method: 'POST',
      body: slugDojo ? { slugDojo } : {},
    });
  },

  probarConexionImap(slugDojo, payload) {
    return request(`/api/dojos/${slugDojo}/probar-imap`, {
      method: 'POST',
      body: payload,
    });
  },

  sincronizarCuotas(slugDojo) {
    return request(`/api/dojos/${slugDojo}/sincronizar-cuotas`, {
      method: 'POST',
    });
  },

  actualizarMontoCuota(slugDojo, cuotaId, montoEsperado) {
    return request(`/api/dojos/${slugDojo}/cuotas/${cuotaId}/monto`, {
      method: 'PATCH',
      body: { montoEsperado },
    });
  },

  // Tasas de cambio automáticas (VE / AR)
  obtenerTasas(pais) {
    const qs = pais ? `?pais=${encodeURIComponent(pais)}` : '';
    return request(`/api/tasas${qs}`);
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

  // Webhook / Simulador Técnico de Correo Bancario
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

  obtenerEstadoPagoPublico(pagoId) {
    return request(`/api/public/pagos/${encodeURIComponent(pagoId)}/estado`);
  },
};

export default api;
