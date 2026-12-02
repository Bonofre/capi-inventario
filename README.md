# 🏠 Capi Hogar

![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_18-20232A?logo=react&logoColor=61DAFB)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-5A0FC8?logo=pwa&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![OpenCV](https://img.shields.io/badge/OpenCV-5C3EE8?logo=opencv&logoColor=white)

**Aplicación instalable (PWA) para administrar una casa**: qué hay en la despensa, qué está por vencer, cuánto se gasta cada mes y qué conviene comprar. Incluye una cámara de seguridad integrada. Está en producción en mi servidor y la usa mi familia.

---

## 🎯 El problema

En una casa se compran productos repetidos, otros se vencen al fondo del refrigerador y las cuentas de luz o agua se pagan tarde. Nadie sabe con certeza cuánto se gasta ni en qué. Capi Hogar convierte cada compra en datos y entrega respuestas concretas: **qué hay, qué se va a botar, qué comprar y cuánto va a costar.**

## ✨ Funcionalidades

| Módulo | Qué hace |
|---|---|
| **Inventario por lotes** | Cada compra crea lotes con precio y fecha de vencimiento. Al consumir, sale primero lo que vence antes (FEFO) y se guarda su costo real. |
| **Escáner de código de barras** | Desde la cámara del celular (ZXing). Si el producto no está en la casa, se autocompleta con un **catálogo local de ~9.500 productos chilenos** (Open Food Facts), sin depender de internet. |
| **Consumos** | Registra si algo se consumió, se venció o se desechó, para medir el desperdicio. |
| **Cuentas del hogar** | Luz, agua, gas, internet y teléfono por período, con su estado de pago. |
| **Recetas** | Ingredientes vinculados al inventario. Sugiere recetas para **aprovechar lo que está por vencer**. |
| **Análisis** | Gasto del mes por categoría y su comparación con el mes anterior, historial para gráficos, duración de cada producto y una **predicción de qué comprar y cuánto se gastará** el mes siguiente. |
| **Familia** | El primer usuario queda como administrador. Después, solo un administrador puede agregar integrantes. |
| **Seguridad** | Servicio de cámara con detección de movimiento, grabación de eventos y retención configurable. |

## 🏗️ Arquitectura

```mermaid
flowchart LR
    U[📱 PWA React<br/>celular o PC] -->|HTTPS| CF[Cloudflare Tunnel]
    CF --> API[FastAPI<br/>routers por dominio]
    API --> DB[(PostgreSQL)]
    API --> CAT[(Catálogo local<br/>9.500 productos)]
    CAM[Servicio de cámara<br/>OpenCV] --> GR[/Grabaciones/]
    API -->|consulta eventos| CAM
```

- **Backend** organizado por dominio: `productos`, `compras`, `consumos`, `servicios`, `recetas`, `analisis`, `seguridad` y `auth`.
- **Autenticación JWT** con permisos por rol (administrador o integrante).
- **Pruebas automatizadas** con `pytest`: flujo completo, seguridad y catálogo, sobre SQLite en memoria.
- **Despliegue**: Docker Compose. La API escucha solo en `127.0.0.1` y se publica con HTTPS mediante Cloudflare Tunnel, sin abrir puertos en el router.

## 🧠 Decisiones técnicas

- **Lotes en vez de un contador de stock**: permiten saber qué vence primero y calcular el costo real de lo que se consumió o se botó.
- **Catálogo offline**: escanear en el supermercado tiene que funcionar aunque la señal sea mala.
- **PWA**: se instala en el celular como una app, sin pasar por las tiendas de aplicaciones.

## 📁 Estructura

```
backend/    API FastAPI + pruebas (ver backend/README.md para el detalle de la API)
frontend/   PWA en React + Vite
camara/     servicio de la cámara de seguridad
scripts/    generación del catálogo y migraciones
prototipo/  primera versión en HTML/JS
```

## 🚀 Levantarlo

```bash
cp .env.example .env          # define DB_PASSWORD y SECRET_KEY
docker compose up -d --build
```

La documentación interactiva de la API queda en `http://localhost:8001/docs`.

**Desarrollo y pruebas del backend:**
```bash
cd backend
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
pytest
```

---
Desarrollado por **Brayan Onofre Calle** · [Portafolio](https://bonofreproyectos.cl)
