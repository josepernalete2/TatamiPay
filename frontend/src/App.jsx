import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import LandingPage from './pages/LandingPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import AdminDojoPage from './pages/AdminDojoPage.jsx';
import SuperAdminPage from './pages/SuperAdminPage.jsx';
import PortalAlumnoPage from './pages/PortalAlumnoPage.jsx';

function RedirectAdminIndex() {
  const { usuario } = useAuth();
  if (!usuario) return <Navigate to="/login" replace />;
  if (usuario.rol === 'SUPERADMIN') return <Navigate to="/superadmin" replace />;
  return <Navigate to={`/admin/${usuario.dojo?.slug || 'mi-dojo'}`} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <div className="min-h-screen bg-slate-50 text-slate-900">
            <Routes>
              {/* Portada Comercial B2B SaaS */}
              <Route path="/" element={<LandingPage />} />

              {/* Autenticación */}
              <Route path="/login" element={<LoginPage />} />

              {/* Portal Público del Alumno (sin contraseña, vía link de WhatsApp) */}
              <Route path="/pagar" element={<Navigate to="/pagar/mi-dojo" replace />} />
              <Route path="/pagar/:slugDojo" element={<PortalAlumnoPage />} />

              {/* Consola SuperAdmin (Dueño del SaaS) */}
              <Route
                path="/superadmin"
                element={
                  <ProtectedRoute rolesPermitidos={['SUPERADMIN']}>
                    <SuperAdminPage />
                  </ProtectedRoute>
                }
              />

              {/* Panel de Administración del Dojo (Dueño Academia + Auditoría SuperAdmin) */}
              <Route path="/admin" element={<RedirectAdminIndex />} />
              <Route
                path="/admin/:slugDojo"
                element={
                  <ProtectedRoute rolesPermitidos={['ADMIN_DOJO', 'SUPERADMIN']}>
                    <AdminDojoPage />
                  </ProtectedRoute>
                }
              />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
