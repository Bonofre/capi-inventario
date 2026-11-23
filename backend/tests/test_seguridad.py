from datetime import datetime, timedelta, timezone

import pytest

from app.config import settings
from app.db import get_db
from app.main import app
from app.models import EventoSeguridad


@pytest.fixture
def grabaciones(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "grabaciones_dir", str(tmp_path))
    return tmp_path


def crear_eventos(cantidad: int, con_archivo_en=None) -> list[EventoSeguridad]:
    """Eventos cada 10 minutos hacia atrás desde ahora, como los dejaría la cámara."""
    db = next(app.dependency_overrides[get_db]())
    ahora = datetime.now(timezone.utc).replace(microsecond=0)
    eventos = []
    for i in range(cantidad):
        momento = ahora - timedelta(minutes=10 * i)
        archivo = momento.strftime("%Y%m%d_%H%M%S.mp4")
        if con_archivo_en is not None:
            (con_archivo_en / archivo).write_bytes(b"0123456789" * 10)
        eventos.append(EventoSeguridad(momento=momento, confianza=0.1, archivo=archivo))
    db.add_all(eventos)
    db.commit()
    return eventos


def test_eventos_y_paginacion(cliente, admin):
    crear_eventos(5)
    r = cliente.get("/api/seguridad/eventos", params={"limite": 3})
    assert r.status_code == 200, r.text
    primeros = r.json()
    assert len(primeros) == 3 and primeros[0]["tiene_video"]
    assert primeros[0]["momento"] > primeros[1]["momento"]

    resto = cliente.get("/api/seguridad/eventos", params={"limite": 3, "antes_de": primeros[-1]["id"]}).json()
    assert len(resto) == 2
    assert {e["id"] for e in primeros}.isdisjoint(e["id"] for e in resto)

    desde = (datetime.now(timezone.utc) - timedelta(minutes=25)).isoformat()
    resumen = cliente.get("/api/seguridad/resumen", params={"desde": desde}).json()
    assert resumen["movimientos"] == 3 and resumen["total"] == 5 and resumen["ultimo"]


def test_video_solo_con_token_de_medio(cliente, admin, grabaciones):
    evento = crear_eventos(1, con_archivo_en=grabaciones)[0]
    ruta = f"/api/seguridad/eventos/{evento.id}/video"

    # El token normal de la sesión no sirve en la URL, y el de medio no abre el resto de la API
    sesion = cliente.headers["Authorization"].split()[1]
    assert cliente.get(ruta, params={"t": sesion}).status_code == 401
    medio = cliente.get("/api/seguridad/token-medio").json()["token"]
    assert cliente.get("/api/productos", headers={"Authorization": f"Bearer {medio}"}).status_code == 401

    r = cliente.get(ruta, params={"t": medio})
    assert r.status_code == 200 and r.headers["content-type"] == "video/mp4"
    parcial = cliente.get(ruta, params={"t": medio}, headers={"Range": "bytes=0-9"})
    assert parcial.status_code == 206 and parcial.content == b"0123456789"


def test_token_de_medio_vence_a_los_15_minutos(cliente, admin, grabaciones, monkeypatch):
    from app import security

    evento = crear_eventos(1, con_archivo_en=grabaciones)[0]
    ruta = f"/api/seguridad/eventos/{evento.id}/video"
    medio = cliente.get("/api/seguridad/token-medio").json()["token"]
    assert cliente.get(ruta, params={"t": medio}).status_code == 200

    # Uno ya vencido no abre nada
    monkeypatch.setattr(security, "MINUTOS_TOKEN_MEDIO", -1)
    vencido = cliente.get("/api/seguridad/token-medio").json()["token"]
    assert cliente.get(ruta, params={"t": vencido}).status_code == 401


def test_solo_admin_borra_grabaciones(cliente, admin, grabaciones):
    evento = crear_eventos(1, con_archivo_en=grabaciones)[0]
    cliente.post("/api/auth/registro", json={"nombre": "Hijo", "email": "hijo@casa.cl", "password": "secreto2"})
    token_admin = cliente.headers["Authorization"]
    r = cliente.post("/api/auth/token", data={"username": "hijo@casa.cl", "password": "secreto2"})
    cliente.headers["Authorization"] = f"Bearer {r.json()['access_token']}"
    assert cliente.delete(f"/api/seguridad/eventos/{evento.id}").status_code == 403

    cliente.headers["Authorization"] = token_admin
    assert cliente.delete(f"/api/seguridad/eventos/{evento.id}").status_code == 204
    assert not (grabaciones / evento.archivo).exists()
    assert cliente.get("/api/seguridad/eventos").json() == []


def test_estado_sin_camara(cliente, admin, monkeypatch):
    monkeypatch.setattr(settings, "camara_url", "http://127.0.0.1:9")
    assert cliente.get("/api/seguridad/estado").json() == {
        "conectada": False, "camara": False, "movimiento": False, "grabando": False,
    }
