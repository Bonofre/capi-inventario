import { useState } from 'react';
import { api } from '../api';
import { ConDatos, Vacio } from '../components/Estado';
import { IconoBasura, IconoMasSimple } from '../components/Iconos';
import Modal from '../components/Modal';
import { cantidad } from '../formato';
import { useDatos } from '../useDatos';

function FormReceta({ productos, onGuardado, onCerrar }) {
  const [datos, setDatos] = useState({ nombre: '', porciones: '', instrucciones: '' });
  const [ingredientes, setIngredientes] = useState([{ producto_id: '', cantidad: '1' }]);
  const [error, setError] = useState(null);

  const cambiarIngrediente = (i, campo, valor) =>
    setIngredientes((lista) => lista.map((ing, j) => (j === i ? { ...ing, [campo]: valor } : ing)));

  async function guardar(e) {
    e.preventDefault();
    const validos = ingredientes.filter((i) => i.producto_id);
    if (!validos.length) {
      setError('Agrega al menos un ingrediente.');
      return;
    }
    try {
      await api('/recetas', {
        metodo: 'POST',
        datos: {
          nombre: datos.nombre.trim(),
          porciones: datos.porciones ? Number(datos.porciones) : null,
          instrucciones: datos.instrucciones.trim() || null,
          ingredientes: validos.map((i) => ({ producto_id: Number(i.producto_id), cantidad: Number(i.cantidad) })),
        },
      });
      onGuardado();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Modal titulo="Nueva receta" onCerrar={onCerrar}>
      <form className="form" onSubmit={guardar}>
        <div className="fila-campos">
          <label className="campo" style={{ gridColumn: 'span 2' }}>
            <span>Nombre</span>
            <input required autoFocus value={datos.nombre} onChange={(e) => setDatos({ ...datos, nombre: e.target.value })} placeholder="Ej: Panqueques" />
          </label>
          <label className="campo">
            <span>Porciones</span>
            <input type="number" min="1" inputMode="numeric" value={datos.porciones} onChange={(e) => setDatos({ ...datos, porciones: e.target.value })} />
          </label>
        </div>
        <div className="campo">
          <span>Ingredientes del inventario</span>
          {ingredientes.map((ing, i) => (
            <div key={i} style={{ display: 'flex', gap: 8 }}>
              <select className="input" style={{ flex: 1 }} value={ing.producto_id} onChange={(e) => cambiarIngrediente(i, 'producto_id', e.target.value)} aria-label={`Ingrediente ${i + 1}`}>
                <option value="">Elige…</option>
                {productos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre} ({p.unidad})
                  </option>
                ))}
              </select>
              <input className="input" style={{ width: 90 }} type="number" min="0.01" step="any" inputMode="decimal" value={ing.cantidad} onChange={(e) => cambiarIngrediente(i, 'cantidad', e.target.value)} aria-label="Cantidad" />
              {ingredientes.length > 1 && (
                <button type="button" className="btn icono" aria-label="Quitar ingrediente" onClick={() => setIngredientes(ingredientes.filter((_, j) => j !== i))}>
                  <IconoBasura />
                </button>
              )}
            </div>
          ))}
          <button type="button" className="btn chico" style={{ justifySelf: 'start' }} onClick={() => setIngredientes([...ingredientes, { producto_id: '', cantidad: '1' }])}>
            <IconoMasSimple /> Ingrediente
          </button>
        </div>
        <label className="campo">
          <span>Preparación</span>
          <textarea value={datos.instrucciones} onChange={(e) => setDatos({ ...datos, instrucciones: e.target.value })} />
        </label>
        {error && <div className="mensaje error">{error}</div>}
        <div className="modal-pie">
          <button type="button" className="btn" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn primario">
            Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function TarjetaSugerencia({ s }) {
  return (
    <li>
      <span className={`icono-item ${s.usa_por_vencer.length ? 'alerta' : ''}`}>{s.nombre[0]}</span>
      <span className="principal">
        <strong>{s.nombre}</strong>
        <small>
          {s.usa_por_vencer.length > 0 && `Aprovecha: ${s.usa_por_vencer.join(', ')}`}
          {s.usa_por_vencer.length > 0 && s.faltantes.length > 0 && ' · '}
          {s.faltantes.length > 0 && `Falta: ${s.faltantes.join(', ')}`}
        </small>
      </span>
      <span className={`badge ${s.se_puede_preparar ? 'ok' : 'neutro'}`}>{s.se_puede_preparar ? 'Se puede hacer' : 'Faltan cosas'}</span>
    </li>
  );
}

export default function Recetas() {
  const sugerencias = useDatos(() => api('/analisis/recetas'));
  const recetas = useDatos(() => api('/recetas'));
  const productos = useDatos(() => api('/productos'));
  const [creando, setCreando] = useState(false);
  const [abierta, setAbierta] = useState(null);

  const recargar = () => {
    sugerencias.recargar();
    recetas.recargar();
  };

  async function eliminar(receta) {
    if (!window.confirm(`¿Borrar la receta “${receta.nombre}”?`)) return;
    await api(`/recetas/${receta.id}`, { metodo: 'DELETE' });
    setAbierta(null);
    recargar();
  }

  return (
    <>
      <header className="encabezado">
        <div>
          <p className="kicker">Para no botar comida</p>
          <h1>Recetas</h1>
        </div>
        <button type="button" className="btn primario" onClick={() => setCreando(true)} disabled={!productos.datos?.length}>
          <IconoMasSimple /> Receta
        </button>
      </header>

      <section className="panel">
        <div className="panel-cabeza">
          <div>
            <p className="kicker">Con lo que vence pronto</p>
            <h2>Qué cocinar</h2>
          </div>
        </div>
        <ConDatos consulta={sugerencias}>
          {(lista) =>
            lista.length === 0 ? (
              <Vacio titulo="Aún no hay recetas">Agrega las recetas que hacen en casa y aquí aparecerán ordenadas según lo que está por vencer.</Vacio>
            ) : (
              <ul className="lista">
                {lista.map((s) => (
                  <TarjetaSugerencia key={s.receta_id} s={s} />
                ))}
              </ul>
            )
          }
        </ConDatos>
      </section>

      <section className="panel">
        <div className="panel-cabeza">
          <h2>Todas las recetas</h2>
        </div>
        <ConDatos consulta={recetas}>
          {(lista) =>
            lista.length === 0 ? (
              <Vacio titulo="Sin recetas" />
            ) : (
              <ul className="lista">
                {lista.map((r) => (
                  <li key={r.id}>
                    <span className="principal">
                      <strong>{r.nombre}</strong>
                      <small>{r.ingredientes.map((i) => i.producto).join(', ')}</small>
                    </span>
                    <button type="button" className="btn chico" onClick={() => setAbierta(r)}>
                      Ver
                    </button>
                  </li>
                ))}
              </ul>
            )
          }
        </ConDatos>
      </section>

      {abierta && (
        <Modal titulo={abierta.nombre} onCerrar={() => setAbierta(null)}>
          <div className="form">
            {abierta.porciones && <span className="badge neutro" style={{ justifySelf: 'start' }}>{abierta.porciones} porciones</span>}
            <ul className="lista">
              {abierta.ingredientes.map((i) => (
                <li key={i.producto_id}>
                  <span className="principal">
                    <strong>{i.producto}</strong>
                  </span>
                  <span className="valor numero">{cantidad(i.cantidad)}</span>
                </li>
              ))}
            </ul>
            {abierta.instrucciones && <p style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--text-2)', lineHeight: 1.6 }}>{abierta.instrucciones}</p>}
            <div className="modal-pie">
              <button type="button" className="btn peligro" onClick={() => eliminar(abierta)}>
                <IconoBasura /> Borrar
              </button>
            </div>
          </div>
        </Modal>
      )}

      {creando && productos.datos && (
        <FormReceta
          productos={productos.datos}
          onCerrar={() => setCreando(false)}
          onGuardado={() => {
            setCreando(false);
            recargar();
          }}
        />
      )}
    </>
  );
}
