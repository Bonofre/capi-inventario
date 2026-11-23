const pesos = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
const pesosCortos = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const numero = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 });

export const dinero = (valor) => pesos.format(valor ?? 0);
export const dineroCorto = (valor) => (Math.abs(valor) >= 10000 ? pesosCortos.format(valor) : pesos.format(valor));
export const cantidad = (valor) => numero.format(valor ?? 0);

export function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const mesActual = () => hoyISO().slice(0, 7);

export function sumarMeses(mes, n) {
  const [a, m] = mes.split('-').map(Number);
  const indice = a * 12 + (m - 1) + n;
  return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}`;
}

export function nombreMes(mes, { corto = false } = {}) {
  const [a, m] = mes.split('-').map(Number);
  const fecha = new Date(a, m - 1, 1);
  return corto
    ? fecha.toLocaleDateString('es-CL', { month: 'short' }).replace('.', '')
    : fecha.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
}

// Las fechas "YYYY-MM-DD" se leen como fecha local (no UTC) para que no se corran un día
const leerFecha = (iso) => {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d);
};

export const fecha = (iso) =>
  iso ? leerFecha(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }).replace('.', '') : '';

export const fechaLarga = (iso) =>
  iso ? leerFecha(iso).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }) : '';

export function diasHasta(iso) {
  return Math.round((leerFecha(iso) - leerFecha(hoyISO())) / 86400000);
}

export function textoVencimiento(dias) {
  if (dias < 0) return dias === -1 ? 'Venció ayer' : `Venció hace ${-dias} días`;
  if (dias === 0) return 'Vence hoy';
  if (dias === 1) return 'Vence mañana';
  return `Vence en ${dias} días`;
}

export const CATEGORIAS = {
  alimentos: 'Alimentos',
  bebidas: 'Bebidas',
  aseo: 'Aseo personal',
  limpieza: 'Limpieza',
  ropa: 'Ropa',
  utiles: 'Útiles',
  mascotas: 'Mascotas',
  otros: 'Otros',
};

export const SERVICIOS = {
  luz: 'Luz',
  agua: 'Agua',
  gas: 'Gas',
  internet: 'Internet',
  telefono: 'Plan de teléfono',
  otro: 'Otro',
};

export const UNIDADES_CONSUMO = { luz: 'kWh', agua: 'm³', gas: 'm³' };

export const MOTIVOS = { consumido: 'Se usó', vencido: 'Se venció', desechado: 'Se botó' };

export const inicial = (texto) => (texto?.trim()?.[0] ?? '?').toUpperCase();
