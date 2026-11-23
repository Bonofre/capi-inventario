import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { Cargando } from './components/Estado';
import { useSesion } from './sesion';
import Analisis from './pages/Analisis';
import Compras from './pages/Compras';
import Cuentas from './pages/Cuentas';
import Familia from './pages/Familia';
import Inicio from './pages/Inicio';
import Inventario from './pages/Inventario';
import Login from './pages/Login';
import Mas from './pages/Mas';
import NuevaCompra from './pages/NuevaCompra';
import Recetas from './pages/Recetas';
import Seguridad from './pages/Seguridad';

export default function App() {
  const { usuario, listo } = useSesion();

  if (!listo) return <Cargando />;
  if (!usuario) return <Login />;

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Inicio />} />
        <Route path="inventario" element={<Inventario />} />
        <Route path="compras" element={<Compras />} />
        <Route path="compras/nueva" element={<NuevaCompra />} />
        <Route path="cuentas" element={<Cuentas />} />
        <Route path="analisis" element={<Analisis />} />
        <Route path="recetas" element={<Recetas />} />
        <Route path="seguridad" element={<Seguridad />} />
        <Route path="familia" element={<Familia />} />
        <Route path="mas" element={<Mas />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
