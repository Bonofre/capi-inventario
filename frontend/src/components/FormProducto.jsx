import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { CATEGORIAS } from '../formato';
import Modal from './Modal';

const VACIO = { nombre: '', categoria: 'alimentos', unidad: 'unidad', codigo_barra: '', stock_minimo: 0, perecible: false };

/** Crear o editar un producto. Llama a onGuardado con el producto que devuelve la API. */
export default function FormProducto({ producto, inicial, onGuardado, onCerrar }) {
  const [datos, setDatos] = useState({ ...VACIO, ...inicial, ...producto });
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [sugerido, setSugerido] = useState(false);
  const cambiar = (campo, valor) => setDatos((d) => ({ ...d, [campo]: valor }));
  const nombreActual = useRef(datos.nombre);
  nombreActual.current = datos.nombre;

  /** Si el código no está en la casa pero sí en el catálogo de Open Food Facts, llena lo que falte. */
  async function sugerir(codigo) {
    if (producto || !codigo?.trim()) return;
    try {
      const s = await api(`/productos/catalogo/${encodeURIComponent(codigo.trim())}`);
      // Nunca pisa un nombre que ya escribió la persona
      if (nombreActual.current.trim()) return;
      setDatos((d) => ({ ...d, nombre: s.nombre, categoria: s.categoria, perecible: s.perecible }));
      setSugerido(true);
    } catch {
      // No está en el catálogo: se llena a mano
    }
  }

  useEffect(() => {
    sugerir(inicial?.codigo_barra);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function guardar(e) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    const cuerpo = {
      nombre: datos.nombre.trim(),
      categoria: datos.categoria,
      unidad: datos.unidad.trim() || 'unidad',
      codigo_barra: datos.codigo_barra?.trim() || null,
      stock_minimo: Number(datos.stock_minimo) || 0,
      perecible: datos.perecible,
    };
    try {
      const guardado = producto
        ? await api(`/productos/${producto.id}`, { metodo: 'PATCH', datos: cuerpo })
        : await api('/productos', { metodo: 'POST', datos: cuerpo });
      onGuardado(guardado);
    } catch (err) {
      setError(err.message);
      setEnviando(false);
    }
  }

  return (
    <Modal titulo={producto ? 'Editar producto' : 'Nuevo producto'} onCerrar={onCerrar}>
      <form className="form" onSubmit={guardar}>
        <label className="campo">
          <span>Nombre</span>
          <input required autoFocus value={datos.nombre} onChange={(e) => cambiar('nombre', e.target.value)} placeholder="Ej: Leche entera 1 L" />
        </label>
        {sugerido && <div className="mensaje info">Datos sacados del catálogo: revisa que estén bien antes de guardar.</div>}
        <div className="fila-campos">
          <label className="campo">
            <span>Categoría</span>
            <select value={datos.categoria} onChange={(e) => cambiar('categoria', e.target.value)}>
              {Object.entries(CATEGORIAS).map(([valor, nombre]) => (
                <option key={valor} value={valor}>
                  {nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>Unidad</span>
            <input list="unidades" value={datos.unidad} onChange={(e) => cambiar('unidad', e.target.value)} />
            <datalist id="unidades">
              {['unidad', 'kg', 'g', 'lt', 'ml', 'paquete', 'caja', 'rollo'].map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
          </label>
        </div>
        <div className="fila-campos">
          <label className="campo">
            <span>Stock mínimo</span>
            <input type="number" min="0" step="any" inputMode="decimal" value={datos.stock_minimo} onChange={(e) => cambiar('stock_minimo', e.target.value)} />
            <small>Avisa cuando quede esto o menos</small>
          </label>
          <label className="campo">
            <span>Código de barra</span>
            <input inputMode="numeric" value={datos.codigo_barra ?? ''} onChange={(e) => cambiar('codigo_barra', e.target.value)} onBlur={(e) => sugerir(e.target.value)} placeholder="Opcional" />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={datos.perecible} onChange={(e) => cambiar('perecible', e.target.checked)} />
          Tiene fecha de vencimiento
        </label>
        {error && <div className="mensaje error">{error}</div>}
        <div className="modal-pie">
          <button type="button" className="btn" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn primario" disabled={enviando}>
            {enviando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
