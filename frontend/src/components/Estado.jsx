export function Cargando() {
  return <div className="cargando">Cargando…</div>;
}

export function Vacio({ titulo, children }) {
  return (
    <div className="vacio">
      <strong>{titulo}</strong>
      {children}
    </div>
  );
}

export function MensajeError({ mensaje, onReintentar }) {
  if (!mensaje) return null;
  return (
    <div className="mensaje error" role="alert">
      {mensaje}{' '}
      {onReintentar && (
        <button type="button" className="link-boton" onClick={onReintentar}>
          Reintentar
        </button>
      )}
    </div>
  );
}

/** Muestra cargando/error y, cuando hay datos, el contenido. */
export function ConDatos({ consulta, children }) {
  if (consulta.error && !consulta.datos) return <MensajeError mensaje={consulta.error} onReintentar={consulta.recargar} />;
  if (!consulta.datos) return <Cargando />;
  return children(consulta.datos);
}
