import { Link } from 'react-router-dom';
import { IconoCuentas, IconoFamilia, IconoRecetas, IconoSalir, IconoSeguridad } from '../components/Iconos';
import { useSesion } from '../sesion';

export default function Mas() {
  const { usuario, salir } = useSesion();
  return (
    <>
      <header className="encabezado">
        <div>
          <p className="kicker">Hola, {usuario.nombre}</p>
          <h1>Más</h1>
        </div>
      </header>
      <div className="menu-mas">
        <Link to="/cuentas">
          <IconoCuentas />
          <span>
            Cuentas
            <small>Luz, agua, gas, internet y teléfono</small>
          </span>
        </Link>
        <Link to="/recetas">
          <IconoRecetas />
          <span>
            Recetas
            <small>Qué cocinar con lo que está por vencer</small>
          </span>
        </Link>
        <Link to="/seguridad">
          <IconoSeguridad />
          <span>
            Seguridad
            <small>Cámara en vivo y grabaciones</small>
          </span>
        </Link>
        <Link to="/familia">
          <IconoFamilia />
          <span>
            Familia
            <small>Quiénes usan la app</small>
          </span>
        </Link>
        <button type="button" onClick={salir}>
          <IconoSalir />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </>
  );
}
