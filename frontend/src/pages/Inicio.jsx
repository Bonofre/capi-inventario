import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { ConDatos, Vacio } from '../components/Estado';
import FormConsumo from '../components/FormConsumo';
import { estadoProducto } from '../estadoProducto';
import { cantidad, dinero, fecha, fechaLarga, hoyISO, MOTIVOS, textoVencimiento } from '../formato';
import { useSesion } from '../sesion';
import { useDatos } from '../useDatos';
import { TarjetaSugerencia } from './Recetas';

function Reloj() {
  const [ahora, setAhora] = useState(new Date());
  useEffect(() => {
    const intervalo = setInterval(() => setAhora(new Date()), 30000);
    return () => clearInterval(intervalo);
  }, []);
  return (
    <span className="badge neutro numero" style={{ fontSize: '0.88rem', padding: '8px 12px' }}>
      {ahora.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}
    </span>
  );
}

function Movimientos() {
  const datos = useDatos(async () => {
    const [compras, consumos] = await Promise.all([
      api('/compras', { params: { limite: 6 } }),
      api('/consumos', { params: { limite: 6 } }),
    ]);
    return [
      ...compras.map((c) => ({
        clave: `c${c.id}`,
        fecha: c.fecha,
        entrada: true,
        titulo: `Compra${c.tienda ? ` en ${c.tienda}` : ''}`,
        detalle: `${c.items.length} productos · ${dinero(c.total)}`,
      })),
      ...consumos.map((c) => ({
        clave: `u${c.id}`,
        fecha: c.fecha,
        entrada: false,
        titulo: `${MOTIVOS[c.motivo]}: ${c.producto}`,
        detalle: `${cantidad(c.cantidad)}${c.motivo !== 'consumido' ? ` · se perdieron ${dinero(c.costo)}` : ''}`,
      })),
    ]
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
      .slice(0, 6);
  });

  return (
    <section className="panel">
      <div className="panel-cabeza">
        <div>
          <p className="kicker">Lo último</p>
          <h2>Movimientos recientes</h2>
        </div>
      </div>
      <ConDatos consulta={datos}>
        {(lista) =>
          lista.length === 0 ? (
            <Vacio titulo="Sin movimientos todavía" />
          ) : (
            <ul className="lista">
              {lista.map((m) => (
                <li key={m.clave}>
                  <span className={`icono-item ${m.entrada ? '' : 'salida'}`}>{m.entrada ? '+' : '−'}</span>
                  <span className="principal">
                    <strong>{m.titulo}</strong>
                    <small>
                      {m.detalle} · {fecha(m.fecha)}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          )
        }
      </ConDatos>
    </section>
  );
}

export default function Inicio() {
  const { usuario } = useSesion();
  const resumen = useDatos(() => api('/analisis/resumen'));
  const productos = useDatos(() => api('/productos'));
  const porVencer = useDatos(() => api('/analisis/por-vencer', { params: { dias: 7 } }));
  const prediccion = useDatos(() => api('/analisis/prediccion'));
  const recetas = useDatos(() => api('/analisis/recetas'));
  const [sacando, setSacando] = useState(null); // { lote, motivo }

  const porReponer = (productos.datos ?? []).filter((p) => estadoProducto(p).texto === 'Por reponer').length;
  const pendientes = resumen.datos?.servicios_pendientes ?? [];

  return (
    <>
      <header className="encabezado">
        <div>
          <p className="kicker">{fechaLarga(hoyISO())}</p>
          <h1>Hola, {usuario.nombre.split(' ')[0]}</h1>
          <p className="intro">Este es el resumen de lo que tenemos en casa.</p>
        </div>
        <Reloj />
      </header>

      <div className="grid-stats">
        <div className="stat">
          <span className="etiqueta">Gastado este mes</span>
          <strong className="numero">{resumen.datos ? dinero(resumen.datos.total) : '—'}</strong>
          <span className="pie">Compras y cuentas</span>
        </div>
        <Link to="/inventario" className="stat" style={{ color: 'inherit', textDecoration: 'none' }}>
          <span className="etiqueta">Por reponer</span>
          <strong className="numero">{productos.datos ? porReponer : '—'}</strong>
          <span className="pie">de {productos.datos?.length ?? 0} productos</span>
        </Link>
        <div className="stat">
          <span className="etiqueta">Por vencer</span>
          <strong className="numero">{porVencer.datos ? porVencer.datos.length : '—'}</strong>
          <span className="pie">En los próximos 7 días</span>
        </div>
        <Link to="/cuentas" className="stat" style={{ color: 'inherit', textDecoration: 'none' }}>
          <span className="etiqueta">Cuentas por pagar</span>
          <strong className="numero">{dinero(pendientes.reduce((s, c) => s + c.monto, 0))}</strong>
          <span className="pie">{pendientes.length} pendientes</span>
        </Link>
      </div>

      <div className="grid-2">
        <section className="panel">
          <div className="panel-cabeza">
            <div>
              <p className="kicker">Ojo</p>
              <h2>Por vencer</h2>
            </div>
          </div>
          <ConDatos consulta={porVencer}>
            {(lotes) =>
              lotes.length === 0 ? (
                <Vacio titulo="Nada por vencer esta semana" />
              ) : (
                <ul className="lista">
                  {lotes.map((l) => (
                    <li key={l.lote_id}>
                      <span className="principal">
                        <strong>
                          {l.producto} · {cantidad(l.cantidad_restante)}
                        </strong>
                        <small>
                          <span className={`badge ${l.dias_restantes < 0 ? 'danger' : 'warn'}`}>{textoVencimiento(l.dias_restantes)}</span>
                        </small>
                      </span>
                      <span className="acciones">
                        {l.dias_restantes >= 0 && (
                          <button type="button" className="btn chico" onClick={() => setSacando({ lote: l, motivo: 'consumido' })}>
                            Usé
                          </button>
                        )}
                        <button type="button" className="btn chico" onClick={() => setSacando({ lote: l, motivo: 'vencido' })}>
                          Se venció
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )
            }
          </ConDatos>
        </section>

        <section className="panel">
          <div className="panel-cabeza">
            <div>
              <p className="kicker">Próximo mes</p>
              <h2>Qué va a faltar</h2>
            </div>
            <Link to="/analisis" className="link-boton">
              Ver todo
            </Link>
          </div>
          <ConDatos consulta={prediccion}>
            {(p) =>
              p.comprar.length === 0 ? (
                <Vacio titulo="Nada por ahora">Las sugerencias aparecen a medida que se registra lo que se usa.</Vacio>
              ) : (
                <>
                  <ul className="lista">
                    {p.comprar.slice(0, 5).map((c) => (
                      <li key={c.producto_id}>
                        <span className="principal">
                          <strong>{c.producto}</strong>
                          <small>
                            {cantidad(c.cantidad_sugerida)} {c.unidad}
                          </small>
                        </span>
                        <span className="valor numero">{dinero(c.costo_estimado)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="total-compra" style={{ marginTop: 10 }}>
                    <span>Estimado total del mes</span>
                    <strong className="numero">{dinero(p.total_estimado)}</strong>
                  </div>
                </>
              )
            }
          </ConDatos>
        </section>
      </div>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <section className="panel">
          <div className="panel-cabeza">
            <div>
              <p className="kicker">Para no botar comida</p>
              <h2>Qué cocinar</h2>
            </div>
            <Link to="/recetas" className="link-boton">
              Recetas
            </Link>
          </div>
          <ConDatos consulta={recetas}>
            {(lista) =>
              lista.length === 0 ? (
                <Vacio titulo="Sin recetas guardadas" />
              ) : (
                <ul className="lista">
                  {lista.slice(0, 3).map((s) => (
                    <TarjetaSugerencia key={s.receta_id} s={s} />
                  ))}
                </ul>
              )
            }
          </ConDatos>
        </section>
        <Movimientos />
      </div>

      {sacando && (
        <FormConsumo
          producto={{ producto_id: sacando.lote.producto_id, producto: sacando.lote.producto }}
          lote={sacando.lote}
          motivoInicial={sacando.motivo}
          onCerrar={() => setSacando(null)}
          onGuardado={() => {
            setSacando(null);
            porVencer.recargar();
            productos.recargar();
            recetas.recargar();
          }}
        />
      )}
    </>
  );
}
