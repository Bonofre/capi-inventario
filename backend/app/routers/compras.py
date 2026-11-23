from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from ..deps import DB, UsuarioActual
from ..mes import rango_mes
from ..models import Compra, CompraItem, Producto
from ..schemas import CompraCrear, CompraOut, Mes

router = APIRouter(prefix="/compras", tags=["compras"])

_con_items = selectinload(Compra.items).selectinload(CompraItem.producto)


def _obtener(db: DB, compra_id: int) -> Compra:
    compra = db.scalar(select(Compra).where(Compra.id == compra_id).options(_con_items))
    if not compra:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Compra no encontrada")
    return compra


@router.get("", response_model=list[CompraOut])
def listar(db: DB, _: UsuarioActual, mes: Mes | None = None, limite: Annotated[int | None, Query(ge=1)] = None):
    consulta = select(Compra).options(_con_items).order_by(Compra.fecha.desc(), Compra.id.desc())
    if mes:
        inicio, fin = rango_mes(mes)
        consulta = consulta.where(Compra.fecha >= inicio, Compra.fecha < fin)
    return db.scalars(consulta.limit(limite)).all()


@router.get("/{compra_id}", response_model=CompraOut)
def obtener(db: DB, _: UsuarioActual, compra_id: int):
    return _obtener(db, compra_id)


@router.post("", response_model=CompraOut, status_code=status.HTTP_201_CREATED)
def registrar(db: DB, usuario: UsuarioActual, datos: CompraCrear):
    ids = {item.producto_id for item in datos.items}
    encontrados = set(db.scalars(select(Producto.id).where(Producto.id.in_(ids))))
    if faltan := ids - encontrados:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Productos no encontrados: {sorted(faltan)}")

    compra = Compra(
        fecha=datos.fecha,
        tienda=datos.tienda,
        nota=datos.nota,
        usuario_id=usuario.id,
        items=[
            CompraItem(**item.model_dump(), cantidad_restante=item.cantidad) for item in datos.items
        ],
    )
    db.add(compra)
    db.commit()
    return _obtener(db, compra.id)


@router.delete("/{compra_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar(db: DB, _: UsuarioActual, compra_id: int):
    """Para corregir una compra mal ingresada. Si ya se consumió algo de ella, no se permite."""
    compra = _obtener(db, compra_id)
    if any(item.cantidad_restante < item.cantidad for item in compra.items):
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Ya se usó parte de esta compra; corrígela con un consumo en vez de borrarla"
        )
    db.delete(compra)
    db.commit()
