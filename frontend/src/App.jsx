import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext.jsx';
import NavbarDemoSwitcher from './components/NavbarDemoSwitcher.jsx';
import AdminDojoPage from './pages/AdminDojoPage.jsx';
import PortalAlumnoPage from './pages/PortalAlumnoPage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <NavbarDemoSwitcher />
          <Routes>
            <Route path="/" element={<Navigate to="/admin/tauro" replace />} />
            <Route path="/admin" element={<Navigate to="/admin/tauro" replace />} />
            <Route path="/admin/:slugDojo" element={<AdminDojoPage />} />
            <Route path="/pagar" element={<Navigate to="/pagar/tauro" replace />} />
            <Route path="/pagar/:slugDojo" element={<PortalAlumnoPage />} />
            <Route path="*" element={<Navigate to="/admin/tauro" replace />} />
          </Routes>
        </div>
      </ToastProvider>
    </BrowserRouter>
  );
}
