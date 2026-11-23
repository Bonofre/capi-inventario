import { useCallback, useMemo, useState } from 'react';
import { api } from '../api';
import Escaner from '../components/Escaner';
import { ConDatos, Vacio } from '../components/Estado';
import FormConsumo from '../components/FormConsumo';
import FormProducto from '../components/FormProducto';
import { IconoEditar, IconoEscaner, IconoMasSimple } from '../components/Iconos';
import { estadoProducto } from '../estadoProducto';
import { CATEGORIAS, cantidad, inicial } from '../formato';
import { useDatos } from '../useDatos';

const FILTROS = { todos: 'Todos', alerta: 'Para revisar', ...CATEGORIAS };

export default function Inventario() {
  const productos = useDatos(() => api('/productos'));
  const [filtro, setFiltro] = useState('todos');
  const [busqueda, setBusqueda] = useState('');
  const [editando, setEditando] = useState(null); // producto, {} para uno nuevo, o null
  const [usando, setUsando] = useState(null);
  const [escaneando, setEscaneando] = useState(false);
  const [aviso, setAviso] = useState(null);

  const visibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return (productos.datos ?? [])
      .map((p) => ({ ...p, estado: estadoProducto(p) }))
      .filter((p) => !texto || p.nombre.toLowerCase().includes(texto) || p.codigo_barra === texto)
      .filter((p) => {
        if (filtro === 'todos') return true;
        if (filtro === 'alerta') return p.estado.prioridad <= 2;
        return p.categoria === filtro;
      })
      .sort((a, b) => a.estado.prioridad - b.estado.prioridad || a.nombre.localeCompare(b.nombre));
  }, [productos.datos, filtro, busqueda]);

  const alEscanear = useCallback(
    (codigo) => {
      setEscaneando(false);
      const encontrado = productos.datos?.find((p) => p.codigo_barra === codigo);
      if (encontrado) setUsando(encontrado);
      else {
        setAviso(`No hay un producto con el código ${codigo}. Puedes crearlo ahora.`);
        setEditando({ nuevo: true, codigo_barra: codigo });
      }
    },
    [productos.datos],
  );

  return (
    <>
      <header className="encabezado">
        <div>
          <p className="kicker">En casa</p>
          <h1>Inventario</h1>
        </div>
        <div className="acciones">
          <button type="button" className="btn" onClick={() => setEscaneando(true)}>
            <IconoEscaner /> Escanear
          </button>
          <button type="button" className="btn primario" onClick={() => setEditando({ nuevo: true })}>
            <IconoMasSimple /> Producto
          </button>
        </div>
      </header>

      <div className="barra-busqueda">
        <input
          className="input"
          type="search"
          placeholder="Buscar producto"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          aria-label="Buscar producto"
        />
      </div>
      <div className="filtros">
        {Object.entries(FILTROS).map(([valor, texto]) => (
          <button key={valor} type="button" className={`chip ${filtro === valor ? 'activo' : ''}`} onClick={() => setFiltro(valor)}>
            {texto}
          </button>
        ))}
      </div>

      {aviso && <div className="mensaje info" style={{ marginBottom: 12 }}>{aviso}</div>}

      <ConDatos consulta={productos}>
        {() =>
          visibles.length === 0 ? (
            <div className="panel">
              <Vacio titulo={productos.datos.length ? 'Nada por aquí' : 'Todavía no hay productos'}>
                {productos.datos.length
                  ? 'Prueba con otro filtro o búsqueda.'
                  : 'Agrega productos o registra una compra para empezar.'}
              </Vacio>
            </div>
          ) : (
            <div className="productos">
              {visibles.map((p) => (
                <article className="producto" key={p.id}>
                  <div className="producto-cabeza">
                    <span className="icono-item">{inicial(p.nombre)}</span>
                    <div className="principal">
                      <strong>{p.nombre}</strong>
                      <small>{CATEGORIAS[p.categoria]}</small>
                    </div>
                    <span className={`badge ${p.estado.clase}`}>{p.estado.texto}</span>
                  </div>
                  <div className="producto-pie">
                    <span className="producto-stock">
                      {cantidad(p.stock)} <small>{p.unidad}</small>
                    </span>
                    <div className="acciones">
                      <button type="button" className="btn chico icono" onClick={() => setEditando(p)} aria-label={`Editar ${p.nombre}`}>
                        <IconoEditar />
                      </button>
                      <button type="button" className="btn chico" onClick={() => setUsando(p)} disabled={p.stock <= 0}>
                        Usar / sacar
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )
        }
      </ConDatos>

      {editando && (
        <FormProducto
          producto={editando.nuevo ? null : editando}
          inicial={editando.nuevo ? editando : undefined}
          onCerrar={() => {
            setEditando(null);
            setAviso(null);
          }}
          onGuardado={() => {
            setEditando(null);
            setAviso(null);
            productos.recargar();
          }}
        />
      )}
      {usando && (
        <FormConsumo
          producto={usando}
          onCerrar={() => setUsando(null)}
          onGuardado={() => {
            setUsando(null);
            productos.recargar();
          }}
        />
      )}
      {escaneando && <Escaner onDetectado={alEscanear} onCerrar={() => setEscaneando(false)} />}
    </>
  );
}
