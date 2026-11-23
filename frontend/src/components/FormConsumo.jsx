import { useState } from 'react';
import { api } from '../api';
import { cantidad as formatoCantidad, hoyISO, MOTIVOS } from '../formato';
import Modal from './Modal';

/**
 * Registrar que algo salió del inventario.
 * `lote` (opcional) saca de ese lote específico, por ejemplo uno que ya venció.
 */
export default function FormConsumo({ producto, lote, motivoInicial = 'consumido', onGuardado, onCerrar }) {
  const disponible = lote ? lote.cantidad_restante : producto.stock;
  const [cantidad, setCantidad] = useState(lote ? String(lote.cantidad_restante) : '1');
  const [motivo, setMotivo] = useState(motivoInicial);
  const [fecha, setFecha] = useState(hoyISO());
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  async function guardar(e) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api('/consumos', {
        metodo: 'POST',
        datos: {
          producto_id: producto.id ?? producto.producto_id,
          cantidad: Number(cantidad),
          motivo,
          fecha,
          lote_id: lote?.lote_id ?? null,
        },
      });
      onGuardado();
    } catch (err) {
      setError(err.message);
      setEnviando(false);
    }
  }

  const nombre = producto.nombre ?? producto.producto;
  const unidad = producto.unidad ?? '';

  return (
    <Modal titulo={nombre} onCerrar={onCerrar}>
      <form className="form" onSubmit={guardar}>
        <div className="filtros" role="radiogroup" aria-label="Qué pasó">
          {Object.entries(MOTIVOS).map(([valor, texto]) => (
            <button
              key={valor}
              type="button"
              role="radio"
              aria-checked={motivo === valor}
              className={`chip ${motivo === valor ? 'activo' : ''}`}
              onClick={() => setMotivo(valor)}
            >
              {texto}
            </button>
          ))}
        </div>
        <div className="fila-campos">
          <label className="campo">
            <span>Cantidad {unidad && `(${unidad})`}</span>
            <input type="number" required min="0.01" step="any" max={disponible} inputMode="decimal" value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
            <small>Quedan {formatoCantidad(disponible)}</small>
          </label>
          <label className="campo">
            <span>Fecha</span>
            <input type="date" required value={fecha} max={hoyISO()} onChange={(e) => setFecha(e.target.value)} />
          </label>
        </div>
        <div className="fila-campos" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          {[1, 0.5, disponible].filter((v, i, arr) => v > 0 && v <= disponible && arr.indexOf(v) === i).map((v) => (
            <button key={v} type="button" className="btn chico" onClick={() => setCantidad(String(v))}>
              {v === disponible ? 'Todo' : formatoCantidad(v)}
            </button>
          ))}
        </div>
        {error && <div className="mensaje error">{error}</div>}
        <div className="modal-pie">
          <button type="button" className="btn" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn primario" disabled={enviando || disponible <= 0}>
            {enviando ? 'Guardando…' : 'Registrar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
