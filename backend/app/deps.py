from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from .db import get_db
from .models import Rol, Usuario
from .security import leer_token

oauth2 = OAuth2PasswordBearer(tokenUrl="/api/auth/token", auto_error=False)

DB = Annotated[Session, Depends(get_db)]


def usuario_opcional(db: DB, token: Annotated[str | None, Depends(oauth2)]) -> Usuario | None:
    if not token:
        return None
    usuario_id = leer_token(token)
    return db.get(Usuario, usuario_id) if usuario_id else None


def usuario_actual(usuario: Annotated[Usuario | None, Depends(usuario_opcional)]) -> Usuario:
    if usuario is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Sesión inválida o expirada",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return usuario


def solo_admin(usuario: Annotated[Usuario, Depends(usuario_actual)]) -> Usuario:
    if usuario.rol != Rol.admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Solo un administrador puede hacer esto")
    return usuario


UsuarioActual = Annotated[Usuario, Depends(usuario_actual)]
Admin = Annotated[Usuario, Depends(solo_admin)]
