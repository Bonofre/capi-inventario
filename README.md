# Capi Hogar

App web (PWA) para administrar la casa: **inventario, compras, consumos, cuentas de servicios, recetas** y una cámara de seguridad, todo en un solo lugar y para toda la familia.

## Objetivo
Saber qué hay en la casa, cuánto se gasta y qué se está botando. Nació de un problema real: compras repetidas, productos vencidos y cuentas que se olvidaban.

## Qué hace
- **Inventario por lotes**: cada compra registra precio y vencimiento; al consumir sale primero lo que vence antes.
- **Escáner de código de barras** desde el celular, con un catálogo local de ~9.500 productos chilenos (Open Food Facts), sin depender de internet.
- **Cuentas del hogar**: luz, agua, gas, internet… por mes y su estado de pago.
- **Análisis**: gasto mensual por categoría, desperdicio y comparación con el mes anterior.
- **Recetas** vinculadas a los productos del inventario.
- **Familia**: el primer usuario es administrador y agrega a los demás.
- **Seguridad**: panel de la cámara con detección de movimiento y grabaciones.

## Tecnologías
| Parte | Stack |
|---|---|
| Backend | Python, **FastAPI**, SQLAlchemy, PostgreSQL, JWT |
| Frontend | **React 18**, Vite, React Router, PWA, ZXing (escáner) |
| Cámara | Python + OpenCV (servicio aparte) |
| Despliegue | Docker Compose, Cloudflare Tunnel |

## Estructura
```
backend/    → API FastAPI (ver backend/README.md para el detalle)
frontend/   → app React instalable (PWA)
camara/     → servicio de la cámara de seguridad
prototipo/  → primera versión en HTML/JS
scripts/    → utilidades (catálogo, migraciones)
```

## Levantarlo
```bash
cp .env.example .env      # define DB_PASSWORD y SECRET_KEY
docker compose up -d --build
```
La documentación de la API queda en `http://localhost:8001/docs`.
