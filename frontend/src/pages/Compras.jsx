import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { ConDatos, Vacio } from '../components/Estado';
import { IconoBasura, IconoMasSimple } from '../components/Iconos';
import SelectorMes from '../components/SelectorMes';
import { cantidad, dinero, fecha, mesActual } from '../formato';
import { useDatos } from '../useDatos';

export default function Compras() {
  const [mes, setMes] = useState(mesActual());
  const compras = useDatos(() => api('/compras', { params: { mes } }), [mes]);
  const [error, setError] = useState(null);

  async function eliminar(compra) {
    if (!window.confirm(`¿Borrar la compra del ${fecha(compra.fecha)} por ${dinero(compra.total)}?`)) return;
    try {
      await api(`/compras/${compra.id}`, { metodo: 'DELETE' });
      setError(null);
      compras.recargar();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <header className="encabezado">
        <div>
          <p className="kicker">Lo que se compró</p>
          <h1>Compras</h1>
        </div>
        <div className="acciones">
          <SelectorMes mes={mes} onCambiar={setMes} />
          <Link to="/compras/nueva" className="btn primario">
            <IconoMasSimple /> Nueva compra
          </Link>
        </div>
      </header>

      {error && <div className="mensaje error" style={{ marginBottom: 12 }}>{error}</div>}

      <ConDatos consulta={compras}>
        {(lista) => {
          const total = lista.reduce((suma, c) => suma + c.total, 0);
          return (
            <>
              <div className="grid-stats">
                <div className="stat">
                  <span className="etiqueta">Total del mes</span>
                  <strong className="numero">{dinero(total)}</strong>
                  <span className="pie">{lista.length} compras</span>
                </div>
                <div className="stat">
                  <span className="etiqueta">Promedio por compra</span>
                  <strong className="numero">{dinero(lista.length ? total / lista.length : 0)}</strong>
                  <span className="pie">Este mes</span>
                </div>
              </div>

              <section className="panel">
                {lista.length === 0 ? (
                  <Vacio titulo="Sin compras este mes">Registra una con el botón “Nueva compra”.</Vacio>
                ) : (
                  <ul className="lista">
                    {lista.map((c) => (
                      <li key={c.id} style={{ display: 'block' }}>
                        <details className="compra">
                          <summary style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <span className="icono-item">{c.items.length}</span>
                            <span className="principal">
                              <strong>{c.tienda || 'Compra'}</strong>
                              <small>
                                {fecha(c.fecha)} · {c.items.length} {c.items.length === 1 ? 'producto' : 'productos'}
                              </small>
                            </span>
                            <span className="valor numero">{dinero(c.total)}</span>
                          </summary>
                          <ul className="sub-items">
                            {c.items.map((i) => (
                              <li key={i.id}>
                                <span>
                                  {i.producto} × {cantidad(i.cantidad)}
                                  {i.fecha_vencimiento && <small style={{ color: 'var(--muted)' }}> · vence {fecha(i.fecha_vencimiento)}</small>}
                                </span>
                                <span className="numero">{dinero(i.subtotal)}</span>
                              </li>
                            ))}
                            {c.nota && <li style={{ color: 'var(--muted)' }}>{c.nota}</li>}
                            <li>
                              <span />
                              <button type="button" className="btn chico peligro" onClick={() => eliminar(c)}>
                                <IconoBasura /> Borrar
                              </button>
                            </li>
                          </ul>
                        </details>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          );
        }}
      </ConDatos>
    </>
  );
}
