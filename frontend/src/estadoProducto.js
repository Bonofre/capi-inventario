import { diasHasta, textoVencimiento } from './formato';

/** Etiqueta del estado de un producto del inventario: qué tan urgente es mirarlo. */
export function estadoProducto(p) {
  if (p.stock <= 0) return { clase: 'neutro', texto: 'Sin stock', prioridad: 3 };
  if (p.proximo_vencimiento) {
    const dias = diasHasta(p.proximo_vencimiento);
    if (dias < 0) return { clase: 'danger', texto: textoVencimiento(dias), prioridad: 0 };
    if (dias <= 5) return { clase: 'warn', texto: textoVencimiento(dias), prioridad: 1 };
  }
  if (p.stock <= p.stock_minimo) return { clase: 'warn', texto: 'Por reponer', prioridad: 2 };
  return { clase: 'ok', texto: 'Hay suficiente', prioridad: 4 };
}
