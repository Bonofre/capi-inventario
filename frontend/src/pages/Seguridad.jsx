import { useCallback, useEffect, useState } from 'react';
import { api, urlApi } from '../api';
import { ConDatos, MensajeError, Vacio } from '../components/Estado';
import { IconoBasura, IconoPlay } from '../components/Iconos';
import Modal from '../components/Modal';
import { useSesion } from '../sesion';
import { useDatos } from '../useDatos';

const hora = (iso) => new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function diaLocal(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function nombreDia(clave) {
  const [a, m, d] = clave.split('-').map(Number);
  const dia = new Date(a, m - 1, d);
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const diferencia = Math.round((hoy - dia) / 86400000);
  if (diferencia === 0) return 'Hoy';
  if (diferencia === 1) return 'Ayer';
  return dia.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
}

function haceCuanto(iso) {
  const minutos = Math.round((Date.now() - new Date(iso)) / 60000);
  if (minutos < 1) return 'Recién';
  if (minutos < 60) return `Hace ${minutos} min`;
  if (minutos < 60 * 24) return `Hace ${Math.round(minutos / 60)} h`;
  return `Hace ${Math.round(minutos / 1440)} días`;
}

function intensidad(confianza) {
  if (confianza == null) return null;
  if (confianza >= 0.3) return { clase: 'danger', texto: 'Mucho movimiento' };
  if (confianza >= 0.08) return { clase: 'warn', texto: 'Movimiento' };
  return { clase: 'neutro', texto: 'Poco movimiento' };
}

const RENOVAR_TOKEN_MEDIO = 5 * 60 * 1000;

/** Token corto para <img> y <video>; dura 15 min y se renueva cada 5, así el que está en uso siempre tiene 10 por delante. */
function useTokenMedio() {
  const [token, setToken] = useState(null);
  useEffect(() => {
    let vigente = true;
    let pedidoEn = 0;
    const pedir = () => {
      pedidoEn = Date.now();
      api('/seguridad/token-medio')
        .then((r) => vigente && setToken(r.token))
        .catch(() => {});
    };
    // El teléfono congela los temporizadores con la app de fondo: al volver, el token puede estar vencido
    const alVolver = () => {
      if (document.hidden || Date.now() - pedidoEn < RENOVAR_TOKEN_MEDIO) return;
      setToken(null);
      pedir();
    };
    pedir();
    const intervalo = setInterval(pedir, RENOVAR_TOKEN_MEDIO);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      vigente = false;
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, []);
  return token;
}

/** El estado de la cámara se consulta cada pocos segundos mientras la página está a la vista. */
function useEstadoCamara() {
  const [estado, setEstado] = useState(null);
  useEffect(() => {
    let vigente = true;
    const consultar = () => {
      if (document.hidden) return;
      api('/seguridad/estado')
        .then((e) => vigente && setEstado(e))
        .catch(() => vigente && setEstado({ conectada: false }));
    };
    consultar();
    const intervalo = setInterval(consultar, 3000);
    return () => {
      vigente = false;
      clearInterval(intervalo);
    };
  }, []);
  return estado;
}

function EnVivo({ token, estado }) {
  const [activo, setActivo] = useState(true);
  const [oculto, setOculto] = useState(document.hidden);
  const [respaldo, setRespaldo] = useState(false); // fotos sueltas si el navegador no muestra el MJPEG
  const [marca, setMarca] = useState(0);

  useEffect(() => {
    const alCambiar = () => setOculto(document.hidden);
    document.addEventListener('visibilitychange', alCambiar);
    return () => document.removeEventListener('visibilitychange', alCambiar);
  }, []);

  useEffect(() => {
    if (!respaldo || !activo || oculto) return undefined;
    const intervalo = setInterval(() => setMarca(Date.now()), 700);
    return () => clearInterval(intervalo);
  }, [respaldo, activo, oculto]);

  const hayImagen = estado?.conectada && estado?.camara;
  // Si la pestaña no se ve, se corta la transmisión para no gastar datos
  const mostrar = Boolean(token && activo && !oculto && hayImagen);
  // La transmisión se abre con el token del momento y lo sigue usando: si tomara cada token
  // renovado, la imagen se cortaría y reconectaría cada 5 min. El backend lo revisa solo al conectar.
  const [tokenVivo, setTokenVivo] = useState(null);
  useEffect(() => {
    setTokenVivo(mostrar ? token : null);
  }, [mostrar]); // eslint-disable-line react-hooks/exhaustive-deps
  const src = !mostrar ? null : respaldo ? urlApi('/seguridad/foto', { t: token, m: marca }) : tokenVivo && urlApi('/seguridad/vivo', { t: tokenVivo });

  return (
    <section className="panel">
      <div className="panel-cabeza">
        <div>
          <p className="kicker">Cámara</p>
          <h2>En vivo</h2>
        </div>
        <div className="acciones">
          {estado?.grabando && <span className="badge danger">● Grabando</span>}
          {estado?.movimiento && !estado?.grabando && <span className="badge warn">Movimiento</span>}
          {hayImagen && (
            <button type="button" className="btn chico" onClick={() => setActivo((a) => !a)}>
              {activo ? 'Pausar' : 'Ver'}
            </button>
          )}
        </div>
      </div>
      <div className="vivo">
        {src ? (
          <img src={src} alt="Imagen en vivo de la cámara" onError={() => !respaldo && setRespaldo(true)} />
        ) : (
          <div className="vivo-mensaje">
            {estado === null
              ? 'Conectando…'
              : !estado.conectada
                ? 'El servicio de la cámara no responde.'
                : !estado.camara
                  ? 'La cámara está desconectada del servidor.'
                  : 'Transmisión en pausa.'}
          </div>
        )}
      </div>
    </section>
  );
}

function Grabacion({ evento, token, onCerrar }) {
  // Fijo mientras el video está abierto: cambiar el src lo reiniciaría
  const [tokenFijo] = useState(token);
  return (
    <Modal titulo={`${nombreDia(diaLocal(evento.momento))}, ${hora(evento.momento)}`} onCerrar={onCerrar}>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video className="video-grabacion" src={urlApi(`/seguridad/eventos/${evento.id}/video`, { t: tokenFijo })} controls autoPlay playsInline />
    </Modal>
  );
}

function Eventos({ token, onCambio }) {
  const { usuario } = useSesion();
  const [paginas, setPaginas] = useState([]);
  const [hayMas, setHayMas] = useState(true);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);
  const [viendo, setViendo] = useState(null);

  const cargar = useCallback(async (antesDe) => {
    setCargando(true);
    try {
      const lista = await api('/seguridad/eventos', { params: { limite: 60, antes_de: antesDe } });
      setPaginas((previas) => (antesDe ? [...previas, ...lista] : lista));
      setHayMas(lista.length === 60);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function borrar(evento) {
    if (!window.confirm(`¿Borrar la grabación de las ${hora(evento.momento)}?`)) return;
    try {
      await api(`/seguridad/eventos/${evento.id}`, { metodo: 'DELETE' });
      setPaginas((lista) => lista.filter((e) => e.id !== evento.id));
      onCambio();
    } catch (err) {
      setError(err.message);
    }
  }

  const porDia = [];
  for (const evento of paginas) {
    const clave = diaLocal(evento.momento);
    if (porDia.at(-1)?.clave !== clave) porDia.push({ clave, eventos: [] });
    porDia.at(-1).eventos.push(evento);
  }

  return (
    <section className="panel">
      <div className="panel-cabeza">
        <div>
          <p className="kicker">Se guardan 30 días</p>
          <h2>Grabaciones</h2>
        </div>
      </div>
      <MensajeError mensaje={error} onReintentar={() => cargar()} />
      {paginas.length === 0 && !cargando && !error && (
        <Vacio titulo="Sin grabaciones">Cuando la cámara detecte movimiento, aparecerá aquí.</Vacio>
      )}
      {porDia.map(({ clave, eventos }) => (
        <div key={clave} className="dia-eventos">
          <h3 className="dia-titulo">
            {nombreDia(clave)} · {eventos.length}
          </h3>
          <ul className="lista">
            {eventos.map((e) => {
              const nivel = intensidad(e.confianza);
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    className="icono-item boton-play"
                    disabled={!e.tiene_video || !token}
                    onClick={() => setViendo(e)}
                    aria-label={`Ver grabación de las ${hora(e.momento)}`}
                  >
                    <IconoPlay />
                  </button>
                  <span className="principal">
                    <strong className="numero">{hora(e.momento)}</strong>
                    <small>{nivel ? <span className={`badge ${nivel.clase}`}>{nivel.texto}</span> : 'Movimiento'}</small>
                  </span>
                  {usuario.rol === 'admin' && (
                    <button type="button" className="btn chico icono peligro" aria-label={`Borrar grabación de las ${hora(e.momento)}`} onClick={() => borrar(e)}>
                      <IconoBasura />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {hayMas && paginas.length > 0 && (
        <button type="button" className="btn bloque" disabled={cargando} onClick={() => cargar(paginas.at(-1).id)}>
          {cargando ? 'Cargando…' : 'Ver más antiguas'}
        </button>
      )}
      {viendo && <Grabacion evento={viendo} token={token} onCerrar={() => setViendo(null)} />}
    </section>
  );
}

export default function Seguridad() {
  const token = useTokenMedio();
  const estado = useEstadoCamara();
  const resumen = useDatos(() => {
    const inicioDia = new Date();
    inicioDia.setHours(0, 0, 0, 0);
    return api('/seguridad/resumen', { params: { desde: inicioDia.toISOString() } });
  });

  return (
    <>
      <header className="encabezado">
        <div>
          <p className="kicker">Cámara de la casa</p>
          <h1>Seguridad</h1>
        </div>
      </header>

      <ConDatos consulta={resumen}>
        {(r) => (
          <div className="grid-stats">
            <div className="stat">
              <span className="etiqueta">Movimientos hoy</span>
              <strong className="numero">{r.movimientos}</strong>
              <span className="pie">{r.total} grabaciones guardadas</span>
            </div>
            <div className="stat">
              <span className="etiqueta">Último movimiento</span>
              <strong className="numero">{r.ultimo ? hora(r.ultimo).slice(0, 5) : '—'}</strong>
              <span className="pie">{r.ultimo ? haceCuanto(r.ultimo) : 'Todavía nada'}</span>
            </div>
          </div>
        )}
      </ConDatos>

      <EnVivo token={token} estado={estado} />
      <Eventos token={token} onCambio={resumen.recargar} />
    </>
  );
}
