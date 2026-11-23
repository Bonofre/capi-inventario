from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from .config import settings

ALGORITMO = "HS256"
# Va escrito en la URL (puede quedar en logs o en el historial): que dure poco. La página lo renueva cada 5 min.
MINUTOS_TOKEN_MEDIO = 15


def hashear_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verificar_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode(), password_hash.encode())


def crear_token(usuario_id: int) -> str:
    expira = datetime.now(timezone.utc) + timedelta(minutes=settings.token_minutos)
    return jwt.encode({"sub": str(usuario_id), "exp": expira}, settings.secret_key, ALGORITMO)


def crear_token_medio(usuario_id: int) -> str:
    """Token corto que va en la URL de los videos y la cámara en vivo; solo sirve para eso."""
    expira = datetime.now(timezone.utc) + timedelta(minutes=MINUTOS_TOKEN_MEDIO)
    return jwt.encode({"sub": str(usuario_id), "exp": expira, "uso": "medio"}, settings.secret_key, ALGORITMO)


def leer_token(token: str, uso: str | None = None) -> int | None:
    try:
        datos = jwt.decode(token, settings.secret_key, algorithms=[ALGORITMO])
        # Un token de medio quedó escrito en una URL: no debe abrir el resto de la API
        if datos.get("uso") != uso:
            return None
        return int(datos["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
