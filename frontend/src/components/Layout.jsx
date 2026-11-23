import { NavLink, Outlet } from 'react-router-dom';
import { inicial } from '../formato';
import { useSesion } from '../sesion';
import {
  IconoAnalisis,
  IconoCompras,
  IconoCuentas,
  IconoFamilia,
  IconoInicio,
  IconoInventario,
  IconoMas,
  IconoRecetas,
  IconoSalir,
  IconoSeguridad,
} from './Iconos';

const SECCIONES = [
  { ruta: '/', nombre: 'Inicio', Icono: IconoInicio },
  { ruta: '/inventario', nombre: 'Inventario', Icono: IconoInventario },
  { ruta: '/compras', nombre: 'Compras', Icono: IconoCompras },
  { ruta: '/cuentas', nombre: 'Cuentas', Icono: IconoCuentas },
  { ruta: '/analisis', nombre: 'Análisis', Icono: IconoAnalisis },
  { ruta: '/recetas', nombre: 'Recetas', Icono: IconoRecetas },
  { ruta: '/seguridad', nombre: 'Seguridad', Icono: IconoSeguridad },
  { ruta: '/familia', nombre: 'Familia', Icono: IconoFamilia },
];

// En el celular caben 5: las demás secciones quedan en "Más"
const EN_BARRA_MOVIL = ['/', '/inventario', '/compras', '/analisis'];

export default function Layout() {
  const { usuario, salir } = useSesion();

  return (
    <div className="app">
      <aside className="sidebar">
        <NavLink to="/" className="marca">
          <img src="/icono.svg" alt="" />
          Capi Hogar
        </NavLink>
        <nav className="nav-lateral" aria-label="Secciones">
          {SECCIONES.map(({ ruta, nombre, Icono }) => (
            <NavLink key={ruta} to={ruta} end={ruta === '/'}>
              <Icono />
              {nombre}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-pie">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="icono-item">{inicial(usuario.nombre)}</span>
            <span>
              <strong style={{ color: 'var(--text)', display: 'block' }}>{usuario.nombre}</strong>
              {usuario.rol === 'admin' ? 'Administrador' : 'Miembro'}
            </span>
          </div>
          <button type="button" className="btn chico" onClick={salir}>
            <IconoSalir /> Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="contenido">
        <Outlet />
      </main>

      <nav className="nav-movil" aria-label="Secciones">
        {SECCIONES.filter((s) => EN_BARRA_MOVIL.includes(s.ruta)).map(({ ruta, nombre, Icono }) => (
          <NavLink key={ruta} to={ruta} end={ruta === '/'}>
            <Icono />
            {nombre}
          </NavLink>
        ))}
        <NavLink to="/mas">
          <IconoMas />
          Más
        </NavLink>
      </nav>
    </div>
  );
}
