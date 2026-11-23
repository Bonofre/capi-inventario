# Capi Hogar — API

FastAPI + PostgreSQL. La documentación interactiva (Swagger) queda en `http://<servidor>:8001/docs`.

## Levantar en el servidor

```bash
cp .env.example .env   # en la raíz del proyecto; cambia las claves
docker compose up -d --build
```

### Publicar con Cloudflare Tunnel

La API solo escucha en `127.0.0.1:8001` del servidor. En el túnel existente se agrega una regla de ingress:

```yaml
ingress:
  - hostname: capi.bonofreproyectos.cl
    service: http://localhost:8001
  # ...las demás reglas que ya existan
```

y se crea el DNS: `cloudflared tunnel route dns <nombre-del-tunel> capi.bonofreproyectos.cl`. Cloudflare entrega el HTTPS, que es lo que necesita la PWA.

Luego, desde `https://capi.bonofreproyectos.cl/docs`, llama a `POST /api/auth/registro`. El primer usuario que se registra queda como **admin**, y desde ahí solo un admin puede agregar a los demás miembros de la familia.

## Desarrollo local

```bash
cd backend
python3 -m venv .venv && . .venv/bin/activate   # en fish: . .venv/bin/activate.fish
pip install -r requirements-dev.txt
pytest                                            # las pruebas usan SQLite en memoria
uvicorn app.main:app --reload                     # usa DATABASE_URL del .env
```

## Cómo se modela

| Qué | Dónde | Notas |
|---|---|---|
| Productos | `/api/productos` | categoría (alimentos, aseo, ropa, útiles…), unidad, stock mínimo, código de barra |
| Compras | `/api/compras` | cada ítem tiene precio y vencimiento, y es un **lote** del inventario |
| Consumos | `/api/consumos` | salida del inventario: `consumido`, `vencido` o `desechado`. Sale primero lo que vence antes y guarda su costo |
| Cuentas | `/api/servicios` | luz, agua, gas, internet, teléfono… por periodo `YYYY-MM` |
| Recetas | `/api/recetas` | ingredientes vinculados a productos |

## Catálogo de productos (Open Food Facts)

Al escanear un código que aún no está en la casa, el formulario se llena con los datos de la tabla `catalogo` (`GET /api/productos/catalogo/{codigo}`): unos 9.500 productos que se venden en Chile o tienen código 780, con las marcas, mayúsculas y cantidades corregidas. No consulta internet; si el código no está, se llena a mano.

Para regenerarlo con una descarga nueva de [Open Food Facts](https://world.openfoodfacts.org/data) (licencia ODbL):

```bash
python3 scripts/catalogo/extraer_catalogo.py ~/Descargas/en.openfoodfacts.org.products.csv   # en el PC, deja backend/app/datos/catalogo.tsv.gz
docker compose up -d --build api && docker compose exec api python -m app.catalogo          # en el servidor
```

## Análisis (`/api/analisis/...`)

- `resumen?mes=` — total del mes, por categoría y por servicio, top productos, desperdicio, cambio vs. el mes anterior y cuentas sin pagar.
- `historial?meses=6` — gasto mes a mes, para gráficos.
- `por-vencer?dias=7` — lotes por vencer (y los ya vencidos que siguen en casa).
- `duracion` — cuánto dura cada producto, cuándo se acaba y cuánto se gasta en él al mes.
- `prediccion?mes=` — qué comprar el próximo mes y cuánto, qué **no** comprar (te alcanza, se bota mucho, no se usa) y estimación de las cuentas.
- `recetas?dias=5` — recetas ordenadas para aprovechar lo que vence pronto.

Las estimaciones usan el promedio de los últimos 90 días. Mientras más consumos se registren, mejores serán las predicciones.
