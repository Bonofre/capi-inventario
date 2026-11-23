import { useState } from 'react';
import { api } from '../api';
import { ConDatos, Vacio } from '../components/Estado';
import { BarrasHorizontales, GastoMensual } from '../components/Graficos';
import SelectorMes from '../components/SelectorMes';
import { CATEGORIAS, SERVICIOS, cantidad, dinero, fecha, mesActual, nombreMes } from '../formato';
import { useDatos } from '../useDatos';

const PESTANAS = {
  gasto: 'Gasto',
  proximo: 'Próximo mes',
  duracion: 'Cuánto dura',
};

const etiquetaCategoria = (clave) => CATEGORIAS[clave] ?? SERVICIOS[clave] ?? clave;

function Variacion({ pct }) {
  if (pct === null || pct === undefined) return <span className="pie">Sin datos del mes anterior</span>;
  const sube = pct > 0;
  return (
    <span className={`pie ${sube ? 'delta-sube' : 'delta-baja'}`}>
      {sube ? '▲' : '▼'} {Math.abs(pct)}% vs. mes anterior
    </span>
  );
}

function Gasto() {
  const [mes, setMes] = useState(mesActual());
  const resumen = useDatos(() => api('/analisis/resumen', { params: { mes } }), [mes]);
  const historial = useDatos(() => api('/analisis/historial', { params: { meses: 6, hasta: mes } }), [mes]);

  return (
    <>
      <div style={{ marginBottom: 16 }}>
        <SelectorMes mes={mes} onCambiar={setMes} />
      </div>
      <ConDatos consulta={resumen}>
        {(r) => (
          <>
            <div className="grid-stats">
              <div className="stat">
                <span className="etiqueta">Gasto total</span>
                <strong className="numero">{dinero(r.total)}</strong>
                <Variacion pct={r.variacion_pct} />
              </div>
              <div className="stat">
                <span className="etiqueta">Compras</span>
                <strong className="numero">{dinero(r.total_compras)}</strong>
                <span className="pie">Productos de la casa</span>
              </div>
              <div className="stat">
                <span className="etiqueta">Cuentas</span>
                <strong className="numero">{dinero(r.total_servicios)}</strong>
                <span className="pie">Luz, agua, gas, internet…</span>
              </div>
              <div className="stat">
                <span className="etiqueta">Se perdió</span>
                <strong className="numero">{dinero(r.total_desperdicio)}</strong>
                <span className="pie">Vencido o botado</span>
              </div>
            </div>

            <section className="panel">
              <div className="panel-cabeza">
                <div>
                  <p className="kicker">Últimos 6 meses</p>
                  <h2>Gasto por mes</h2>
                </div>
              </div>
              <ConDatos consulta={historial}>
                {(meses) =>
                  meses.every((m) => m.total === 0) ? (
                    <Vacio titulo="Aún no hay gastos registrados" />
                  ) : (
                    <GastoMensual meses={meses} />
                  )
                }
              </ConDatos>
            </section>

            <div className="grid-2" style={{ marginTop: 16 }}>
              <section className="panel">
                <div className="panel-cabeza">
                  <div>
                    <p className="kicker">{nombreMes(mes)}</p>
                    <h2>En qué se gastó</h2>
                  </div>
                </div>
                {r.por_categoria.length + r.por_servicio.length === 0 ? (
                  <Vacio titulo="Sin gastos este mes" />
                ) : (
                  <BarrasHorizontales filas={[...r.por_categoria, ...r.por_servicio].sort((a, b) => b.monto - a.monto)} etiqueta={etiquetaCategoria} />
                )}
              </section>
              <section className="panel">
                <div className="panel-cabeza">
                  <div>
                    <p className="kicker">{nombreMes(mes)}</p>
                    <h2>Productos en que más se gastó</h2>
                  </div>
                </div>
                {r.top_productos.length === 0 ? <Vacio titulo="Sin compras este mes" /> : <BarrasHorizontales filas={r.top_productos} />}
              </section>
            </div>
          </>
        )}
      </ConDatos>
    </>
  );
}

function ProximoMes() {
  const prediccion = useDatos(() => api('/analisis/prediccion'));
  return (
    <ConDatos consulta={prediccion}>
      {(p) => (
        <>
          <div className="grid-stats">
            <div className="stat">
              <span className="etiqueta">Gasto estimado</span>
              <strong className="numero">{dinero(p.total_estimado)}</strong>
              <span className="pie" style={{ textTransform: 'capitalize' }}>{nombreMes(p.mes)}</span>
            </div>
            <div className="stat">
              <span className="etiqueta">Compras</span>
              <strong className="numero">{dinero(p.total_compras_estimado)}</strong>
              <span className="pie">{p.comprar.length} productos</span>
            </div>
            <div className="stat">
              <span className="etiqueta">Cuentas</span>
              <strong className="numero">{dinero(p.total_servicios_estimado)}</strong>
              <span className="pie">Promedio últimos 3 meses</span>
            </div>
          </div>

          <section className="panel">
            <div className="panel-cabeza">
              <div>
                <p className="kicker">Lista sugerida</p>
                <h2>Qué comprar</h2>
              </div>
            </div>
            {p.comprar.length === 0 ? (
              <Vacio titulo="Nada que comprar por ahora">Mientras más consumos se registren, mejor será la sugerencia.</Vacio>
            ) : (
              <ul className="lista">
                {p.comprar.map((c) => (
                  <li key={c.producto_id}>
                    <span className="principal">
                      <strong>
                        {c.producto} · {cantidad(c.cantidad_sugerida)} {c.unidad}
                      </strong>
                      <small>
                        Se usan ~{cantidad(c.consumo_mensual_estimado)} al mes · quedarán {cantidad(c.stock_util)}
                        {c.nota && <><br />{c.nota}</>}
                      </small>
                    </span>
                    {c.confianza === 'baja' && <span className="badge neutro">Pocos datos</span>}
                    <span className="valor numero">{dinero(c.costo_estimado)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="grid-2" style={{ marginTop: 16 }}>
            <section className="panel">
              <div className="panel-cabeza">
                <div>
                  <p className="kicker">Para ahorrar</p>
                  <h2>Qué no comprar</h2>
                </div>
              </div>
              {p.no_comprar.length === 0 ? (
                <Vacio titulo="Sin alertas" />
              ) : (
                <ul className="lista">
                  {p.no_comprar.map((n) => (
                    <li key={n.producto_id}>
                      <span className="icono-item alerta">!</span>
                      <span className="principal">
                        <strong>{n.producto}</strong>
                        <small>{n.motivo}</small>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="panel">
              <div className="panel-cabeza">
                <div>
                  <p className="kicker">Estimación</p>
                  <h2>Cuentas del mes</h2>
                </div>
              </div>
              {p.servicios_estimados.length === 0 ? (
                <Vacio titulo="Sin historial de cuentas" />
              ) : (
                <BarrasHorizontales filas={p.servicios_estimados} etiqueta={etiquetaCategoria} />
              )}
            </section>
          </div>
        </>
      )}
    </ConDatos>
  );
}

function Duracion() {
  const duracion = useDatos(() => api('/analisis/duracion'));
  return (
    <section className="panel">
      <div className="panel-cabeza">
        <div>
          <p className="kicker">Según los últimos 90 días</p>
          <h2>Cuánto dura cada cosa</h2>
        </div>
      </div>
      <ConDatos consulta={duracion}>
        {(filas) =>
          filas.length === 0 ? (
            <Vacio titulo="Todavía no hay datos">Registra compras y lo que se va usando.</Vacio>
          ) : (
            <div className="tabla-wrap">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th className="num">Uso diario</th>
                    <th className="num">Dura una compra</th>
                    <th className="num">Quedan</th>
                    <th>Se acaba</th>
                    <th className="num">Gasto al mes</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map((f) => (
                    <tr key={f.producto_id}>
                      <td>{f.producto}</td>
                      <td className="num">
                        {cantidad(f.consumo_diario)} {f.unidad}
                      </td>
                      <td className="num">{f.dias_que_dura_una_compra != null ? `${Math.round(f.dias_que_dura_una_compra)} días` : '—'}</td>
                      <td className="num">
                        {cantidad(f.stock_actual)} {f.unidad}
                      </td>
                      <td>
                        {f.se_acaba_aprox ? (
                          <span className={`badge ${f.dias_restantes <= 7 ? 'warn' : 'neutro'}`}>{fecha(f.se_acaba_aprox)}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="num">{dinero(f.gasto_mensual_promedio)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </ConDatos>
    </section>
  );
}

export default function Analisis() {
  const [pestana, setPestana] = useState('gasto');
  return (
    <>
      <header className="encabezado">
        <div>
          <p className="kicker">Para gastar mejor</p>
          <h1>Análisis</h1>
        </div>
      </header>
      <div className="filtros" role="tablist">
        {Object.entries(PESTANAS).map(([valor, texto]) => (
          <button
            key={valor}
            type="button"
            role="tab"
            aria-selected={pestana === valor}
            className={`chip ${pestana === valor ? 'activo' : ''}`}
            onClick={() => setPestana(valor)}
          >
            {texto}
          </button>
        ))}
      </div>
      {pestana === 'gasto' && <Gasto />}
      {pestana === 'proximo' && <ProximoMes />}
      {pestana === 'duracion' && <Duracion />}
    </>
  );
}
