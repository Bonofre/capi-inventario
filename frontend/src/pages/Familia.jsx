import { useState } from 'react';
import { api } from '../api';
import { ConDatos } from '../components/Estado';
import { IconoBasura, IconoMasSimple } from '../components/Iconos';
import Modal from '../components/Modal';
import { inicial } from '../formato';
import { useSesion } from '../sesion';
import { useDatos } from '../useDatos';

function FormMiembro({ onGuardado, onCerrar }) {
  const [datos, setDatos] = useState({ nombre: '', email: '', password: '', rol: 'miembro' });
  const [error, setError] = useState(null);
  const cambiar = (campo) => (e) => setDatos({ ...datos, [campo]: e.target.value });

  async function guardar(e) {
    e.preventDefault();
    try {
      await api('/auth/registro', { metodo: 'POST', datos });
      onGuardado();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Modal titulo="Agregar a la familia" onCerrar={onCerrar}>
      <form className="form" onSubmit={guardar}>
        <label className="campo">
          <span>Nombre</span>
          <input required autoFocus value={datos.nombre} onChange={cambiar('nombre')} />
        </label>
        <label className="campo">
          <span>Correo</span>
          <input type="email" required value={datos.email} onChange={cambiar('email')} />
        </label>
        <label className="campo">
          <span>Contraseña inicial</span>
          <input type="text" required minLength={6} value={datos.password} onChange={cambiar('password')} autoComplete="new-password" />
          <small>Mínimo 6 caracteres. Compártela con esa persona.</small>
        </label>
        <label className="campo">
          <span>Permisos</span>
          <select value={datos.rol} onChange={cambiar('rol')}>
            <option value="miembro">Miembro: registra compras, consumos y cuentas</option>
            <option value="admin">Administrador: además agrega o quita personas</option>
          </select>
        </label>
        {error && <div className="mensaje error">{error}</div>}
        <div className="modal-pie">
          <button type="button" className="btn" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn primario">
            Agregar
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Familia() {
  const { usuario } = useSesion();
  const familia = useDatos(() => api('/auth/familia'));
  const [agregando, setAgregando] = useState(false);
  const [error, setError] = useState(null);
  const esAdmin = usuario.rol === 'admin';

  async function quitar(miembro) {
    if (!window.confirm(`¿Quitar a ${miembro.nombre} de la app?`)) return;
    try {
      await api(`/auth/familia/${miembro.id}`, { metodo: 'DELETE' });
      setError(null);
      familia.recargar();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <header className="encabezado">
        <div>
          <p className="kicker">En equipo</p>
          <h1>La familia</h1>
          <p className="intro">El control de la casa es de todos: cada uno puede registrar lo que compra y usa.</p>
        </div>
        {esAdmin && (
          <button type="button" className="btn primario" onClick={() => setAgregando(true)}>
            <IconoMasSimple /> Agregar
          </button>
        )}
      </header>

      {error && <div className="mensaje error" style={{ marginBottom: 12 }}>{error}</div>}

      <section className="panel">
        <ConDatos consulta={familia}>
          {(lista) => (
            <ul className="lista">
              {lista.map((m) => (
                <li key={m.id}>
                  <span className="icono-item">{inicial(m.nombre)}</span>
                  <span className="principal">
                    <strong>
                      {m.nombre} {m.id === usuario.id && '(tú)'}
                    </strong>
                    <small>{m.email}</small>
                  </span>
                  <span className={`badge ${m.rol === 'admin' ? 'info' : 'neutro'}`}>{m.rol === 'admin' ? 'Admin' : 'Miembro'}</span>
                  {esAdmin && m.id !== usuario.id && (
                    <button type="button" className="btn chico icono peligro" aria-label={`Quitar a ${m.nombre}`} onClick={() => quitar(m)}>
                      <IconoBasura />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </ConDatos>
      </section>

      {agregando && (
        <FormMiembro
          onCerrar={() => setAgregando(false)}
          onGuardado={() => {
            setAgregando(false);
            familia.recargar();
          }}
        />
      )}
    </>
  );
}
