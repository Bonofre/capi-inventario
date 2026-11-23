import { useState } from 'react';
import { dinero, dineroCorto, nombreMes } from '../formato';

function maximoLimpio(valor) {
  if (valor <= 0) return 1;
  const potencia = 10 ** Math.floor(Math.log10(valor));
  const paso = [1, 2, 2.5, 5, 10].find((p) => p * potencia >= valor) ?? 10;
  return paso * potencia;
}

// Barra con la punta redondeada (4px) y la base recta
function barra(x, y, ancho, alto, radio) {
  const r = Math.min(radio, alto, ancho / 2);
  if (alto <= 0) return '';
  return `M${x},${y + alto}V${y + r}Q${x},${y} ${x + r},${y}H${x + ancho - r}Q${x + ancho},${y} ${x + ancho},${y + r}V${y + alto}Z`;
}

const SERIES = [
  { clave: 'compras', nombre: 'Compras', color: 'var(--serie-1)' },
  { clave: 'servicios', nombre: 'Cuentas', color: 'var(--serie-2)' },
];

/** Gasto por mes: compras + cuentas apiladas. */
export function GastoMensual({ meses }) {
  const [activo, setActivo] = useState(null);
  const W = 600;
  const H = 220;
  const izq = 46;
  const abajo = 24;
  const arriba = 8;
  const alto = H - abajo - arriba;
  const maximo = maximoLimpio(Math.max(...meses.map((m) => m.compras + m.servicios)));
  const ranura = (W - izq) / meses.length;
  const ancho = Math.min(28, ranura * 0.55);
  const escala = (v) => (v / maximo) * alto;
  const marcas = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maximo);

  return (
    <div className="grafico">
      <div className="leyenda">
        {SERIES.map((s) => (
          <span key={s.clave}>
            <i style={{ background: s.color }} />
            {s.nombre}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Gasto por mes, compras y cuentas">
        {marcas.map((m) => (
          <g key={m}>
            <line className="eje" x1={izq} x2={W} y1={arriba + alto - escala(m)} y2={arriba + alto - escala(m)} />
            <text x={izq - 8} y={arriba + alto - escala(m) + 4} textAnchor="end">
              {dineroCorto(m)}
            </text>
          </g>
        ))}
        {meses.map((m, i) => {
          const x = izq + ranura * i + (ranura - ancho) / 2;
          const hCompras = escala(m.compras);
          const hServicios = escala(m.servicios);
          const brecha = hCompras > 0 && hServicios > 0 ? 2 : 0;
          const yCompras = arriba + alto - hCompras;
          const yServicios = yCompras - brecha - hServicios;
          return (
            <g key={m.mes}>
              {/* la punta redondeada va solo en el segmento de arriba */}
              {hServicios > 0 ? (
                <rect x={x} y={yCompras} width={ancho} height={hCompras} fill="var(--serie-1)" />
              ) : (
                <path d={barra(x, yCompras, ancho, hCompras, 4)} fill="var(--serie-1)" />
              )}
              <path d={barra(x, yServicios, ancho, hServicios, 4)} fill="var(--serie-2)" />
              <text x={izq + ranura * i + ranura / 2} y={H - 6} textAnchor="middle">
                {nombreMes(m.mes, { corto: true })}
              </text>
              <rect
                x={izq + ranura * i}
                y={0}
                width={ranura}
                height={H}
                fill="transparent"
                onMouseEnter={() => setActivo(i)}
                onMouseLeave={() => setActivo(null)}
                onClick={() => setActivo(activo === i ? null : i)}
              />
            </g>
          );
        })}
      </svg>
      {activo !== null && (
        <div
          className="tooltip"
          style={{
            left: `${((izq + ranura * activo + ranura / 2) / W) * 100}%`,
            top: `${((arriba + alto - escala(meses[activo].compras + meses[activo].servicios)) / H) * 100}%`,
          }}
        >
          <strong>{nombreMes(meses[activo].mes)}</strong>
          {SERIES.map((s) => (
            <div key={s.clave}>
              <span>
                <i style={{ background: s.color }} />
                {s.nombre}
              </span>
              <span className="numero">{dinero(meses[activo][s.clave])}</span>
            </div>
          ))}
          <div>
            <span>Total</span>
            <span className="numero">{dinero(meses[activo].compras + meses[activo].servicios)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

/** Barras horizontales de una sola serie (gasto por categoría, top productos…). */
export function BarrasHorizontales({ filas, etiqueta = (clave) => clave }) {
  const maximo = Math.max(...filas.map((f) => f.monto), 1);
  return (
    <div className="barras-h">
      {filas.map((f) => (
        <div className="barra-h" key={f.clave} title={`${etiqueta(f.clave)}: ${dinero(f.monto)}`}>
          <span className="nombre">{etiqueta(f.clave)}</span>
          <div className="pista">
            <div className="relleno" style={{ width: `${(f.monto / maximo) * 100}%` }} />
          </div>
          <span className="monto">{dinero(f.monto)}</span>
        </div>
      ))}
    </div>
  );
}
