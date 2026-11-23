import { mesActual, nombreMes, sumarMeses } from '../formato';
import { IconoDerecha, IconoIzquierda } from './Iconos';

export default function SelectorMes({ mes, onCambiar, permitirFuturo = false }) {
  const esLimite = !permitirFuturo && mes >= mesActual();
  return (
    <div className="selector-mes">
      <button type="button" className="btn" onClick={() => onCambiar(sumarMeses(mes, -1))} aria-label="Mes anterior">
        <IconoIzquierda />
      </button>
      <span>{nombreMes(mes)}</span>
      <button
        type="button"
        className="btn"
        onClick={() => onCambiar(sumarMeses(mes, 1))}
        disabled={esLimite}
        aria-label="Mes siguiente"
      >
        <IconoDerecha />
      </button>
    </div>
  );
}
