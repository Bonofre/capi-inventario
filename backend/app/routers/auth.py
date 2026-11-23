from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from ..deps import DB, Admin, UsuarioActual, usuario_opcional
from ..models import Rol, Usuario
from ..schemas import EstadoSesion, Token, UsuarioCrear, UsuarioOut
from ..security import crear_token, hashear_password, verificar_password

router = APIRouter(prefix="/auth", tags=["sesión y familia"])


@router.get("/estado", response_model=EstadoSesion)
def estado(db: DB):
    """Si todavía no hay usuarios, la app muestra el formulario para crear el primer admin."""
    return EstadoSesion(hay_usuarios=db.scalar(select(func.count(Usuario.id))) > 0)


@router.post("/token", response_model=Token)
def iniciar_sesion(db: DB, form: Annotated[OAuth2PasswordRequestForm, Depends()]):
    """Login. En `username` va el correo."""
    usuario = db.scalar(select(Usuario).where(Usuario.email == form.username.lower()))
    if not usuario or not verificar_password(form.password, usuario.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Correo o contraseña incorrectos")
    return Token(access_token=crear_token(usuario.id), usuario=usuario)


@router.post("/registro", response_model=UsuarioOut, status_code=status.HTTP_201_CREATED)
def registrar(
    db: DB, datos: UsuarioCrear, actual: Annotated[Usuario | None, Depends(usuario_opcional)]
):
    """El primer usuario queda como admin. Después, solo un admin puede agregar a la familia."""
    hay_usuarios = db.scalar(select(func.count(Usuario.id))) > 0
    if hay_usuarios and (actual is None or actual.rol != Rol.admin):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Pide a un administrador que te agregue")

    email = datos.email.lower()
    if db.scalar(select(Usuario).where(Usuario.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Ese correo ya está registrado")

    usuario = Usuario(
        nombre=datos.nombre,
        email=email,
        password_hash=hashear_password(datos.password),
        rol=datos.rol if hay_usuarios else Rol.admin,
    )
    db.add(usuario)
    db.commit()
    return usuario


@router.get("/yo", response_model=UsuarioOut)
def yo(usuario: UsuarioActual):
    return usuario


@router.get("/familia", response_model=list[UsuarioOut])
def familia(db: DB, _: UsuarioActual):
    return db.scalars(select(Usuario).order_by(Usuario.nombre)).all()


@router.delete("/familia/{usuario_id}", status_code=status.HTTP_204_NO_CONTENT)
def quitar_de_familia(db: DB, usuario_id: int, admin: Admin):
    if usuario_id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "No puedes eliminarte a ti mismo")
    usuario = db.get(Usuario, usuario_id)
    if not usuario:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Usuario no encontrado")
    db.delete(usuario)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Este usuario tiene compras o registros a su nombre; no se puede eliminar"
        )
