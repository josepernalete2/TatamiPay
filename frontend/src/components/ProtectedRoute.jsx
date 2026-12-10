import { Navigate, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProtectedRoute({ children, rolesPermitidos = [] }) {
  const { usuario, cargandoAuth } = useAuth();
  const params = useParams();

  if (cargandoAuth) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-slate-600">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
        <p className="text-sm font-medium">Verificando credenciales de seguridad...</p>
      </div>
    );
  }

  if (!usuario) {
    return <Navigate to="/login" replace />;
  }

  if (rolesPermitidos.length > 0 && !rolesPermitidos.includes(usuario.rol)) {
    if (usuario.rol === 'SUPERADMIN') {
      return <Navigate to="/superadmin" replace />;
    }
    if (usuario.rol === 'ADMIN_DOJO' && usuario.dojo?.slug) {
      return <Navigate to={`/admin/${usuario.dojo.slug}`} replace />;
    }
    return <Navigate to="/login" replace />;
  }

  // Aislamiento en cliente: un ADMIN_DOJO solo puede navegar dentro de su propio slugDojo
  if (
    usuario.rol === 'ADMIN_DOJO' &&
    params.slugDojo &&
    usuario.dojo?.slug &&
    params.slugDojo.toLowerCase() !== usuario.dojo.slug.toLowerCase()
  ) {
    return <Navigate to={`/admin/${usuario.dojo.slug}`} replace />;
  }

  return children;
}
