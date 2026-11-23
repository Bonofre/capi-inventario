import { useState } from 'react';
import { api } from '../api';
import { ConDatos, Vacio } from '../components/Estado';
import { IconoBasura, IconoMasSimple } from '../components/Iconos';
import Modal from '../components/Modal';
import SelectorMes from '../components/SelectorMes';
import { cantidad, diasHasta, dinero, fecha, hoyISO, mesActual, SERVICIOS, UNIDADES_CONSUMO } from '../formato';
import { useDatos } from '../useDatos';

function FormCuenta({ mes, onGuardado, onCerrar }) {
  const [datos, setDatos] = useState({ tipo: 'luz', proveedor: '', monto: '', consumo: '', fecha_limite: '', pagado: false });
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const cambiar = (campo, valor) => setDatos((d) => ({ ...d, [campo]: valor }));
  const unidad = UNIDADES_CONSUMO[datos.tipo];

  async function guardar(e) {
    e.preventDefault();
    setEnviando(true);
    try {
      await api('/servicios', {
        metodo: 'POST',
        datos: {
          tipo: datos.tipo,
          proveedor: datos.proveedor.trim() || null,
          periodo: mes,
          monto: Number(datos.monto),
          consumo: unidad && datos.consumo ? Number(datos.consumo) : null,
          unidad_consumo: unidad && datos.consumo ? unidad : null,
          fecha_limite: datos.fecha_limite || null,
          pagado: datos.pagado,
          fecha_pago: datos.pagado ? hoyISO() : null,
        },
      });
      onGuardado();
    } catch (err) {
      setError(err.message);
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="Nueva cuenta" onCerrar={onCerrar}>
      <form className="form" onSubmit={guardar}>
        <div className="filtros" role="radiogroup" aria-label="Servicio">
          {Object.entries(SERVICIOS).map(([valor, nombre]) => (
            <button
              key={valor}
              type="button"
              role="radio"
              aria-checked={datos.tipo === valor}
              className={`chip ${datos.tipo === valor ? 'activo' : ''}`}
              onClick={() => cambiar('tipo', valor)}
            >
              {nombre}
            </button>
          ))}
        </div>
        <div className="fila-campos">
          <label className="campo">
            <span>Monto</span>
            <input type="number" required min="0" step="any" inputMode="decimal" autoFocus value={datos.monto} onChange={(e) => cambiar('monto', e.target.value)} placeholder="$" />
          </label>
          <label className="campo">
            <span>Empresa</span>
            <input value={datos.proveedor} onChange={(e) => cambiar('proveedor', e.target.value)} placeholder="Ej: Enel, Aguas Andinas" />
          </label>
        </div>
        <div className="fila-campos">
          {unidad && (
            <label className="campo">
              <span>Consumo ({unidad})</span>
              <input type="number" min="0" step="any" inputMode="decimal" value={datos.consumo} onChange={(e) => cambiar('consumo', e.target.value)} placeholder="Opcional" />
            </label>
          )}
          <label className="campo">
            <span>Vence el</span>
            <input type="date" value={datos.fecha_limite} onChange={(e) => cambiar('fecha_limite', e.target.value)} />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={datos.pagado} onChange={(e) => cambiar('pagado', e.target.checked)} />
          Ya está pagada
        </label>
        {error && <div className="mensaje error">{error}</div>}
        <div className="modal-pie">
          <button type="button" className="btn" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" className="btn primario" disabled={enviando}>
            Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
}

function estadoCuenta(c) {
  if (c.pagado) return { clase: 'ok', texto: c.fecha_pago ? `Pagada ${fecha(c.fecha_pago)}` : 'Pagada' };
  if (!c.fecha_limite) return { clase: 'warn', texto: 'Por pagar' };
  const dias = diasHasta(c.fecha_limite);
  if (dias < 0) return { clase: 'danger', texto: 'Atrasada' };
  return { clase: 'warn', texto: dias === 0 ? 'Vence hoy' : `Vence en ${dias} d` };
}

export default function Cuentas() {
  const [mes, setMes] = useState(mesActual());
  const cuentas = useDatos(() => api('/servicios', { params: { mes } }), [mes]);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState(null);

  async function accion(promesa) {
    try {
      await promesa;
      setError(null);
      cuentas.recargar();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <header className="encabezado">
        <div>
          <p className="kicker">Servicios de la casa</p>
          <h1>Cuentas</h1>
        </div>
        <div className="acciones">
          <SelectorMes mes={mes} onCambiar={setMes} permitirFuturo />
          <button type="button" className="btn primario" onClick={() => setCreando(true)}>
            <IconoMasSimple /> Cuenta
          </button>
        </div>
      </header>

      {error && <div className="mensaje error" style={{ marginBottom: 12 }}>{error}</div>}

      <ConDatos consulta={cuentas}>
        {(lista) => {
          const total = lista.reduce((s, c) => s + c.monto, 0);
          const pendiente = lista.filter((c) => !c.pagado).reduce((s, c) => s + c.monto, 0);
          return (
            <>
              <div className="grid-stats">
                <div className="stat">
                  <span className="etiqueta">Total del mes</span>
                  <strong className="numero">{dinero(total)}</strong>
                  <span className="pie">{lista.length} cuentas</span>
                </div>
                <div className="stat">
                  <span className="etiqueta">Falta pagar</span>
                  <strong className="numero">{dinero(pendiente)}</strong>
                  <span className="pie">{lista.filter((c) => !c.pagado).length} pendientes</span>
                </div>
              </div>
              <section className="panel">
                {lista.length === 0 ? (
                  <Vacio titulo="Sin cuentas este mes">Agrega la luz, el agua, el gas, internet o el teléfono.</Vacio>
                ) : (
                  <ul className="lista">
                    {lista.map((c) => {
                      const estado = estadoCuenta(c);
                      return (
                        <li key={c.id}>
                          <span className="icono-item">{SERVICIOS[c.tipo][0]}</span>
                          <span className="principal">
                            <strong>{SERVICIOS[c.tipo]}</strong>
                            <small>
                              {[c.proveedor, c.consumo != null && `${cantidad(c.consumo)} ${c.unidad_consumo ?? ''}`, c.fecha_limite && `vence ${fecha(c.fecha_limite)}`]
                                .filter(Boolean)
                                .join(' · ') || ' '}
                            </small>
                          </span>
                          <span style={{ display: 'grid', justifyItems: 'end', gap: 6 }}>
                            <span className="valor numero">{dinero(c.monto)}</span>
                            <span className={`badge ${estado.clase}`}>{estado.texto}</span>
                          </span>
                          <span style={{ display: 'grid', gap: 6 }}>
                            {!c.pagado && (
                              <button
                                type="button"
                                className="btn chico"
                                onClick={() => accion(api(`/servicios/${c.id}`, { metodo: 'PATCH', datos: { pagado: true, fecha_pago: hoyISO() } }))}
                              >
                                Pagar
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn chico icono peligro"
                              aria-label={`Borrar ${SERVICIOS[c.tipo]}`}
                              onClick={() => window.confirm(`¿Borrar la cuenta de ${SERVICIOS[c.tipo]}?`) && accion(api(`/servicios/${c.id}`, { metodo: 'DELETE' }))}
                            >
                              <IconoBasura />
                            </button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </>
          );
        }}
      </ConDatos>

      {creando && (
        <FormCuenta
          mes={mes}
          onCerrar={() => setCreando(false)}
          onGuardado={() => {
            setCreando(false);
            cuentas.recargar();
          }}
        />
      )}
    </>
  );
}
