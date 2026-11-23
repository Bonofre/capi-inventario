import { useEffect, useState } from 'react';
import { api } from '../api';
import { useSesion } from '../sesion';

export default function Login() {
  const { entrar } = useSesion();
  const [primeraVez, setPrimeraVez] = useState(false);
  const [datos, setDatos] = useState({ nombre: '', email: '', password: '' });
  const [verPassword, setVerPassword] = useState(false);
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    api('/auth/estado')
      .then((e) => setPrimeraVez(!e.hay_usuarios))
      .catch(() => {});
  }, []);

  const cambiar = (campo) => (e) => setDatos({ ...datos, [campo]: e.target.value });

  async function enviar(e) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      if (primeraVez) await api('/auth/registro', { metodo: 'POST', datos: datos });
      await entrar(datos.email.trim(), datos.password);
    } catch (err) {
      setError(err.message);
      setEnviando(false);
    }
  }

  return (
    <main className="login">
      <div className="login-caja">
        <section className="login-hero">
          <span className="marca">
            <img src="/icono.svg" alt="" />
            Capi Hogar
          </span>
          <div style={{ display: 'grid', gap: 14 }}>
            <span className="eyebrow">Inventario familiar</span>
            <h1>Familia Onofre Madariaga</h1>
            <p>Compras, productos de la casa, cuentas y lo que va a hacer falta, en un solo lugar.</p>
          </div>
        </section>

        <section className="login-form">
          <h2>{primeraVez ? 'Crear la primera cuenta' : 'Iniciar sesión'}</h2>
          <p className="intro">
            {primeraVez
              ? 'Esta cuenta será la administradora: desde ella se agrega al resto de la familia.'
              : 'Ingresa para ver y actualizar el inventario de la casa.'}
          </p>

          <form className="form" onSubmit={enviar}>
            {primeraVez && (
              <label className="campo">
                <span>Nombre</span>
                <input required value={datos.nombre} onChange={cambiar('nombre')} autoComplete="name" />
              </label>
            )}
            <label className="campo">
              <span>Correo electrónico</span>
              <input
                type="email"
                required
                value={datos.email}
                onChange={cambiar('email')}
                placeholder="nombre@correo.com"
                autoComplete="email"
              />
            </label>
            <label className="campo">
              <span>Contraseña</span>
              <div style={{ position: 'relative' }}>
                <input
                  type={verPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={datos.password}
                  onChange={cambiar('password')}
                  autoComplete={primeraVez ? 'new-password' : 'current-password'}
                  style={{ paddingRight: 92 }}
                />
                <button
                  type="button"
                  className="link-boton"
                  style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)' }}
                  onClick={() => setVerPassword(!verPassword)}
                >
                  {verPassword ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
            </label>

            {error && <div className="mensaje error">{error}</div>}

            <button className="btn primario bloque" type="submit" disabled={enviando}>
              {enviando ? 'Entrando…' : primeraVez ? 'Crear cuenta y entrar' : 'Entrar'}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
