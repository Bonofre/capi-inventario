import { useCallback, useEffect, useState } from 'react';

/** Carga datos de la API y permite recargarlos después de un cambio. */
export function useDatos(cargar, dependencias = []) {
  const [estado, setEstado] = useState({ datos: null, error: null, cargando: true });

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ejecutar = useCallback(cargar, dependencias);

  const recargar = useCallback(async () => {
    setEstado((previo) => ({ ...previo, cargando: true, error: null }));
    try {
      setEstado({ datos: await ejecutar(), error: null, cargando: false });
    } catch (error) {
      setEstado((previo) => ({ ...previo, error: error.message, cargando: false }));
    }
  }, [ejecutar]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  return { ...estado, recargar };
}
