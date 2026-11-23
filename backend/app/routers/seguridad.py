"""Cámara de la casa (lo que antes era jarvis).

La captura, la detección de movimiento y las grabaciones las hace el servicio `camara`
(ver camara/ en la raíz). Esta API solo le pone el login de Capi encima: entrega los
eventos, sirve las grabaciones y retransmite la imagen en vivo.
"""

import re
from datetime import datetime
from pathlib import Path
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse, Response, StreamingResponse
from sqlalchemy import func, select

from ..config import settings
from ..deps import DB, Admin, UsuarioActual
from ..models import EventoSeguridad, Usuario
from ..schemas import EstadoCamara, EventoSeguridadOut, ResumenSeguridad, TokenMedio
from ..security import crear_token_medio, leer_token

router = APIRouter(prefix="/seguridad", tags=["seguridad"])

# Solo se sirven archivos con el nombre que genera la cámara, nunca una ruta que venga de afuera
NOMBRE_GRABACION = re.compile(r"^\d{8}_\d{6}\.mp4$")


def usuario_de_medio(db: DB, t: Annotated[str, Query(description="Token de /seguridad/token-medio")]) -> Usuario:
    usuario_id = leer_token(t, uso="medio")
    usuario = db.get(Usuario, usuario_id) if usuario_id else None
    if usuario is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Enlace vencido; recarga la página")
    return usuario


UsuarioMedio = Annotated[Usuario, Depends(usuario_de_medio)]


def _archivo_de(evento: EventoSeguridad | None) -> Path:
    if not evento or not evento.archivo or not NOMBRE_GRABACION.match(evento.archivo):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Grabación no encontrada")
    return Path(settings.grabaciones_dir) / evento.archivo


@router.get("/token-medio", response_model=TokenMedio)
def token_medio(usuario: UsuarioActual):
    return TokenMedio(token=crear_token_medio(usuario.id))


@router.get("/estado", response_model=EstadoCamara)
async def estado(_: UsuarioActual):
    try:
        async with httpx.AsyncClient(timeout=2) as cliente:
            respuesta = await cliente.get(f"{settings.camara_url}/estado")
            respuesta.raise_for_status()
    except httpx.HTTPError:
        return EstadoCamara(conectada=False)
    return EstadoCamara(conectada=True, **respuesta.json())


@router.get("/resumen", response_model=ResumenSeguridad)
def resumen(db: DB, _: UsuarioActual, desde: datetime):
    """`desde` con zona horaria, por ejemplo el inicio del día: `2026-10-14T00:00:00-03:00`."""
    return ResumenSeguridad(
        movimientos=db.scalar(select(func.count(EventoSeguridad.id)).where(EventoSeguridad.momento >= desde)),
        total=db.scalar(select(func.count(EventoSeguridad.id))),
        ultimo=db.scalar(select(func.max(EventoSeguridad.momento))),
    )


@router.get("/eventos", response_model=list[EventoSeguridadOut])
def eventos(db: DB, _: UsuarioActual, limite: int = Query(60, ge=1, le=500), antes_de: int | None = None):
    """Del más nuevo al más viejo. Para ver más, pasa en `antes_de` el id del último que tienes."""
    consulta = select(EventoSeguridad).order_by(EventoSeguridad.momento.desc(), EventoSeguridad.id.desc())
    if antes_de is not None:
        if (ultimo := db.get(EventoSeguridad, antes_de)) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Evento no encontrado")
        consulta = consulta.where(EventoSeguridad.momento < ultimo.momento)
    return db.scalars(consulta.limit(limite)).all()


@router.delete("/eventos/{evento_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar_evento(db: DB, _: Admin, evento_id: int):
    evento = db.get(EventoSeguridad, evento_id)
    if not evento:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Evento no encontrado")
    if evento.archivo and NOMBRE_GRABACION.match(evento.archivo):
        (Path(settings.grabaciones_dir) / evento.archivo).unlink(missing_ok=True)
    db.delete(evento)
    db.commit()


@router.get("/eventos/{evento_id}/video")
def video(db: DB, _: UsuarioMedio, evento_id: int):
    archivo = _archivo_de(db.get(EventoSeguridad, evento_id))
    if not archivo.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "La grabación ya no está en el disco")
    # FileResponse responde a pedidos por rango: Safari los necesita para reproducir y adelantar
    return FileResponse(archivo, media_type="video/mp4")


@router.get("/foto")
async def foto(_: UsuarioMedio):
    """Una sola imagen de la cámara. Respaldo si el navegador no muestra el video en vivo."""
    try:
        async with httpx.AsyncClient(timeout=3) as cliente:
            respuesta = await cliente.get(f"{settings.camara_url}/foto")
            respuesta.raise_for_status()
    except httpx.HTTPError:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "La cámara no está disponible")
    return Response(respuesta.content, media_type="image/jpeg", headers={"Cache-Control": "no-store"})


@router.get("/vivo")
async def vivo(_: UsuarioMedio):
    """Imagen en vivo (MJPEG): se usa directo como `src` de un `<img>`."""
    cliente = httpx.AsyncClient(timeout=httpx.Timeout(5, read=None))
    try:
        pedido = cliente.build_request("GET", f"{settings.camara_url}/stream")
        respuesta = await cliente.send(pedido, stream=True)
        respuesta.raise_for_status()
    except httpx.HTTPError:
        await cliente.aclose()
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "La cámara no está disponible")

    async def reenviar():
        try:
            async for trozo in respuesta.aiter_raw():
                yield trozo
        finally:
            await respuesta.aclose()
            await cliente.aclose()

    return StreamingResponse(
        reenviar(),
        media_type=respuesta.headers.get("content-type", "multipart/x-mixed-replace; boundary=frame"),
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )
