from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import settings
from .db import Base, engine
from .routers import analisis, auth, compras, consumos, productos, recetas, seguridad, servicios


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Crea las tablas que falten. Cuando haya datos reales y cambie el modelo, conviene pasar a Alembic.
    Base.metadata.create_all(engine)
    yield


app = FastAPI(title="Capi Hogar API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api = APIRouter(prefix="/api")
for modulo in (auth, productos, compras, consumos, servicios, recetas, analisis, seguridad):
    api.include_router(modulo.router)


@api.get("/salud", tags=["sistema"])
def salud():
    return {"ok": True}


app.include_router(api)


# En producción la misma API sirve la web ya compilada (ver Dockerfile en la raíz),
# así todo queda bajo un solo dominio y una sola regla del túnel.
if settings.web_dir and (web := Path(settings.web_dir)).is_dir():
    app.mount("/assets", StaticFiles(directory=web / "assets"), name="assets")

    @app.get("/{ruta:path}", include_in_schema=False)
    def web_app(ruta: str):
        if ruta.startswith("api/"):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Ruta de la API no encontrada")
        archivo = (web / ruta).resolve()
        if ruta and archivo.is_file() and archivo.is_relative_to(web.resolve()):
            return FileResponse(archivo)
        # Cualquier otra ruta la resuelve React Router
        return FileResponse(web / "index.html")
