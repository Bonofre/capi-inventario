// En la web la API vive en el mismo dominio (/api). En la app de Capacitor se define VITE_API_URL=https://capi.bonofreproyectos.cl
const BASE = `${import.meta.env.VITE_API_URL ?? ''}/api`;
const CLAVE_TOKEN = 'capi_token';

function leerToken() {
  try {
    return localStorage.getItem(CLAVE_TOKEN);
  } catch {
    return null;
  }
}

let token = leerToken();

export function guardarToken(nuevo) {
  token = nuevo;
  try {
    if (nuevo) localStorage.setItem(CLAVE_TOKEN, nuevo);
    else localStorage.removeItem(CLAVE_TOKEN);
  } catch {
    // sin almacenamiento (modo privado): la sesión dura mientras la pestaña esté abierta
  }
}

export function hayToken() {
  return Boolean(token);
}

function mensajeDeError(datos, estado) {
  const detalle = datos?.detail;
  if (typeof detalle === 'string') return detalle;
  if (Array.isArray(detalle)) return detalle.map((d) => d.msg).join('. ');
  if (estado >= 500) return 'El servidor tuvo un problema. Intenta de nuevo en un momento.';
  return 'No se pudo completar la acción.';
}

/** URL completa de la API, para usarla como `src` de un <img> o <video>. */
export function urlApi(ruta, params = {}) {
  const url = new URL(BASE + ruta, window.location.origin);
  for (const [clave, valor] of Object.entries(params)) url.searchParams.set(clave, valor);
  return url.toString();
}

export async function api(ruta, { metodo = 'GET', datos, formulario, params } = {}) {
  const url = new URL(BASE + ruta, window.location.origin);
  for (const [clave, valor] of Object.entries(params ?? {})) {
    if (valor !== undefined && valor !== null && valor !== '') url.searchParams.set(clave, valor);
  }

  const headers = {};
  let body;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (formulario) {
    body = new URLSearchParams(formulario);
  } else if (datos !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(datos);
  }

  let respuesta;
  try {
    respuesta = await fetch(url, { method: metodo, headers, body });
  } catch {
    throw new Error('Sin conexión con el servidor de la casa.');
  }

  if (respuesta.status === 401 && token) {
    guardarToken(null);
    window.dispatchEvent(new Event('capi:sesion-expirada'));
  }
  if (respuesta.status === 204) return null;

  const contenido = await respuesta.json().catch(() => null);
  if (!respuesta.ok) throw new Error(mensajeDeError(contenido, respuesta.status));
  return contenido;
}
