// Íconos de trazo simples (24×24, heredan el color del texto)
const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

const crear = (...trazos) =>
  function Icono(props) {
    return (
      <svg {...base} {...props}>
        {trazos.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    );
  };

export const IconoInicio = crear('M3 10.5 12 3l9 7.5', 'M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5');
export const IconoInventario = crear('M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z', 'M3 7.5v9l9 4.5 9-4.5v-9', 'M12 12v9');
export const IconoCompras = crear('M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20 8H6.2', 'M9 20.5h.01', 'M17 20.5h.01');
export const IconoAnalisis = crear('M4 20V10', 'M10 20V4', 'M16 20v-7', 'M22 20H2');
export const IconoMas = crear('M5 12h.01', 'M12 12h.01', 'M19 12h.01');
export const IconoCuentas = crear('M13 2 4 14h7l-1 8 9-12h-7l1-8Z');
export const IconoRecetas = crear('M6 13.9A4 4 0 0 1 7 6a5 5 0 0 1 10 0 4 4 0 0 1 1 7.9V21H6Z', 'M6 17h12');
export const IconoFamilia = crear(
  'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
  'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  'M22 21v-2a4 4 0 0 0-3-3.9',
  'M16 3.1a4 4 0 0 1 0 7.8',
);
export const IconoSalir = crear('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'm16 17 5-5-5-5', 'M21 12H9');
export const IconoMasSimple = crear('M12 5v14', 'M5 12h14');
export const IconoEscaner = crear(
  'M3 7V5a2 2 0 0 1 2-2h2',
  'M17 3h2a2 2 0 0 1 2 2v2',
  'M21 17v2a2 2 0 0 1-2 2h-2',
  'M7 21H5a2 2 0 0 1-2-2v-2',
  'M7 8v8',
  'M11 8v8',
  'M15 8v8',
  'M18 8v8',
);
export const IconoCerrar = crear('M18 6 6 18', 'm6 6 12 12');
export const IconoIzquierda = crear('m15 18-6-6 6-6');
export const IconoDerecha = crear('m9 18 6-6-6-6');
export const IconoBasura = crear('M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6');
export const IconoEditar = crear('M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z');
export const IconoSeguridad = crear('M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z', 'm9 12 2 2 4-4');
export const IconoPlay = crear('M7 4v16l13-8Z');
