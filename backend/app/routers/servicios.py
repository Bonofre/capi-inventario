from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..deps import DB, UsuarioActual
from ..models import PagoServicio, TipoServicio
from ..schemas import Mes, PagoServicioCrear, PagoServicioEditar, PagoServicioOut

router = APIRouter(prefix="/servicios", tags=["cuentas de servicios"])


def _obtener(db: DB, pago_id: int) -> PagoServicio:
    pago = db.get(PagoServicio, pago_id)
    if not pago:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cuenta no encontrada")
    return pago


@router.get("", response_model=list[PagoServicioOut])
def listar(db: DB, _: UsuarioActual, mes: Mes | None = None, tipo: TipoServicio | None = None):
    consulta = select(PagoServicio).order_by(PagoServicio.periodo.desc(), PagoServicio.tipo)
    if mes:
        consulta = consulta.where(PagoServicio.periodo == mes)
    if tipo:
        consulta = consulta.where(PagoServicio.tipo == tipo)
    return db.scalars(consulta).all()


@router.post("", response_model=PagoServicioOut, status_code=status.HTTP_201_CREATED)
def registrar(db: DB, usuario: UsuarioActual, datos: PagoServicioCrear):
    pago = PagoServicio(**datos.model_dump(), usuario_id=usuario.id)
    db.add(pago)
    db.commit()
    return pago


@router.patch("/{pago_id}", response_model=PagoServicioOut)
def editar(db: DB, _: UsuarioActual, pago_id: int, datos: PagoServicioEditar):
    """Para marcarla como pagada: `{"pagado": true, "fecha_pago": "2026-10-14"}`."""
    pago = _obtener(db, pago_id)
    for campo, valor in datos.model_dump(exclude_unset=True).items():
        setattr(pago, campo, valor)
    db.commit()
    return pago


@router.delete("/{pago_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar(db: DB, _: UsuarioActual, pago_id: int):
    db.delete(_obtener(db, pago_id))
    db.commit()
