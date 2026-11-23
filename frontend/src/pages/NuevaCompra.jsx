import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import Escaner from '../components/Escaner';
import { ConDatos } from '../components/Estado';
import FormProducto from '../components/FormProducto';
import { IconoBasura, IconoEscaner, IconoMasSimple } from '../components/Iconos';
import { dinero, hoyISO } from '../formato';
import { useDatos } from '../useDatos';

let siguienteClave = 1;
const itemVacio = (producto_id = '') => ({
  clave: siguienteClave++,
  producto_id,
  cantidad: '1',
  precio_unitario: '',
  fecha_vencimiento: '',
});

export default function NuevaCompra() {
  const navegar = useNavigate();
  const productos = useDatos(() => api('/productos'));
  const [compra, setCompra] = useState({ fecha: hoyISO(), tienda: '', nota: '' });
  const [items, setItems] = useState([itemVacio()]);
  const [creandoPara, setCreandoPara] = useState(null); // {clave, codigo_barra?}
  const [escaneando, setEscaneando] = useState(false);
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const cambiarItem = (clave, campo, valor) =>
    setItems((lista) => lista.map((i) => (i.clave === clave ? { ...i, [campo]: valor } : i)));

  const productoDe = (id) => productos.datos?.find((p) => p.id === Number(id));
  const total = items.reduce((suma, i) => suma + (Number(i.cantidad) || 0) * (Number(i.precio_unitario) || 0), 0);

  const alEscanear = useCallback(
    (codigo) => {
      setEscaneando(false);
      const producto = productos.datos?.find((p) => p.codigo_barra === codigo);
      const nuevo = itemVacio(producto ? String(producto.id) : '');
      // Si el último ítem está vacío, se reemplaza en vez de agregar otro
      setItems((lista) => {
        const ultimo = lista.at(-1);
        return ultimo && !ultimo.producto_id ? [...lista.slice(0, -1), nuevo] : [...lista, nuevo];
      });
      if (!producto) setCreandoPara({ clave: nuevo.clave, codigo_barra: codigo });
    },
    [productos.datos],
  );

  async function guardar(e) {
    e.preventDefault();
    setError(null);
    const validos = items.filter((i) => i.producto_id);
    if (!validos.length) {
      setError('Agrega al menos un producto.');
      return;
    }
    setEnviando(true);
    try {
      await api('/compras', {
        metodo: 'POST',
        datos: {
          fecha: compra.fecha,
          tienda: compra.tienda.trim() || null,
          nota: compra.nota.trim() || null,
          items: validos.map((i) => ({
            producto_id: Number(i.producto_id),
            cantidad: Number(i.cantidad),
            precio_unitario: Number(i.precio_unitario) || 0,
            fecha_vencimiento: i.fecha_vencimiento || null,
          })),
        },
      });
      navegar('/compras');
    } catch (err) {
      setError(err.message);
      setEnviando(false);
    }
  }

  return (
    <>
      <header className="encabezado">
        <div>
          <p className="kicker">Compras</p>
          <h1>Nueva compra</h1>
        </div>
      </header>

      <ConDatos consulta={productos}>
        {(lista) => (
          <form className="form" onSubmit={guardar}>
            <section className="panel form">
              <div className="fila-campos">
                <label className="campo">
                  <span>Fecha</span>
                  <input type="date" required value={compra.fecha} max={hoyISO()} onChange={(e) => setCompra({ ...compra, fecha: e.target.value })} />
                </label>
                <label className="campo">
                  <span>Tienda</span>
                  <input value={compra.tienda} onChange={(e) => setCompra({ ...compra, tienda: e.target.value })} placeholder="Ej: Líder, feria…" />
                </label>
              </div>
            </section>

            <section className="panel form">
              <div className="panel-cabeza" style={{ marginBottom: 0 }}>
                <h2>Productos</h2>
                <button type="button" className="btn chico" onClick={() => setEscaneando(true)}>
                  <IconoEscaner /> Escanear
                </button>
              </div>

              {items.map((item, indice) => {
                const producto = productoDe(item.producto_id);
                return (
                  <div className="item-compra" key={item.clave}>
                    <div className="item-compra-cabeza">
                      <label className="campo" style={{ flex: 1 }}>
                        <span className="oculto-visual">Producto {indice + 1}</span>
                        <select
                          value={item.producto_id}
                          onChange={(e) =>
                            e.target.value === 'nuevo'
                              ? setCreandoPara({ clave: item.clave })
                              : cambiarItem(item.clave, 'producto_id', e.target.value)
                          }
                        >
                          <option value="">Elige un producto…</option>
                          {lista.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nombre}
                            </option>
                          ))}
                          <option value="nuevo">+ Crear producto nuevo</option>
                        </select>
                      </label>
                      {items.length > 1 && (
                        <button
                          type="button"
                          className="btn icono"
                          aria-label="Quitar producto"
                          onClick={() => setItems(items.filter((i) => i.clave !== item.clave))}
                        >
                          <IconoBasura />
                        </button>
                      )}
                    </div>
                    <div className="fila-campos">
                      <label className="campo">
                        <span>Cantidad {producto && `(${producto.unidad})`}</span>
                        <input type="number" required min="0.01" step="any" inputMode="decimal" value={item.cantidad} onChange={(e) => cambiarItem(item.clave, 'cantidad', e.target.value)} />
                      </label>
                      <label className="campo">
                        <span>Precio unitario</span>
                        <input type="number" min="0" step="any" inputMode="decimal" value={item.precio_unitario} onChange={(e) => cambiarItem(item.clave, 'precio_unitario', e.target.value)} placeholder="$" />
                      </label>
                      {(producto?.perecible || item.fecha_vencimiento) && (
                        <label className="campo">
                          <span>Vence</span>
                          <input type="date" value={item.fecha_vencimiento} onChange={(e) => cambiarItem(item.clave, 'fecha_vencimiento', e.target.value)} />
                        </label>
                      )}
                    </div>
                  </div>
                );
              })}

              <button type="button" className="btn" onClick={() => setItems([...items, itemVacio()])}>
                <IconoMasSimple /> Agregar otro producto
              </button>
            </section>

            <section className="panel form">
              <label className="campo">
                <span>Nota</span>
                <textarea value={compra.nota} onChange={(e) => setCompra({ ...compra, nota: e.target.value })} placeholder="Opcional" />
              </label>
              <div className="total-compra">
                <span>Total</span>
                <strong className="numero">{dinero(total)}</strong>
              </div>
              {error && <div className="mensaje error">{error}</div>}
              <div className="acciones" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn" onClick={() => navegar('/compras')}>
                  Cancelar
                </button>
                <button type="submit" className="btn primario" disabled={enviando}>
                  {enviando ? 'Guardando…' : 'Guardar compra'}
                </button>
              </div>
            </section>
          </form>
        )}
      </ConDatos>

      {creandoPara && (
        <FormProducto
          inicial={{ codigo_barra: creandoPara.codigo_barra ?? '' }}
          onCerrar={() => setCreandoPara(null)}
          onGuardado={async (nuevo) => {
            await productos.recargar();
            cambiarItem(creandoPara.clave, 'producto_id', String(nuevo.id));
            setCreandoPara(null);
          }}
        />
      )}
      {escaneando && <Escaner onDetectado={alEscanear} onCerrar={() => setEscaneando(false)} />}
    </>
  );
}
