from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from ..deps import DB, UsuarioActual
from ..inventario import lotes_disponibles
from ..mes import rango_mes
from ..models import CompraItem, Consumo, Producto
from ..schemas import ConsumoCrear, ConsumoOut, Mes

router = APIRouter(prefix="/consumos", tags=["consumos"])


@router.post("", response_model=ConsumoOut, status_code=status.HTTP_201_CREATED)
def registrar(db: DB, usuario: UsuarioActual, datos: ConsumoCrear):
    """Saca productos del inventario: se usaron, se vencieron o se botaron."""
    if not db.get(Producto, datos.producto_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Producto no encontrado")

    if datos.lote_id is not None:
        lote = db.get(CompraItem, datos.lote_id)
        if not lote or lote.producto_id != datos.producto_id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Ese lote no es de este producto")
        lotes = [lote]
    else:
        lotes = lotes_disponibles(db, datos.producto_id)

    disponible = sum(lote.cantidad_restante for lote in lotes)
    if datos.cantidad > disponible + 1e-9:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, f"Solo quedan {disponible:g}; no se pueden sacar {datos.cantidad:g}"
        )

    pendiente, costo = datos.cantidad, 0.0
    for lote in lotes:
        if pendiente <= 0:
            break
        sale = min(pendiente, lote.cantidad_restante)
        lote.cantidad_restante = round(lote.cantidad_restante - sale, 6)
        costo += sale * float(lote.precio_unitario)
        pendiente -= sale

    consumo = Consumo(
        producto_id=datos.producto_id,
        fecha=datos.fecha or date.today(),
        cantidad=datos.cantidad,
        motivo=datos.motivo,
        costo=round(costo, 2),
        usuario_id=usuario.id,
    )
    db.add(consumo)
    db.commit()
    return consumo


@router.get("", response_model=list[ConsumoOut])
def listar(
    db: DB,
    _: UsuarioActual,
    mes: Mes | None = None,
    producto_id: int | None = None,
    limite: Annotated[int | None, Query(ge=1)] = None,
):
    consulta = select(Consumo).order_by(Consumo.fecha.desc(), Consumo.id.desc())
    if mes:
        inicio, fin = rango_mes(mes)
        consulta = consulta.where(Consumo.fecha >= inicio, Consumo.fecha < fin)
    if producto_id:
        consulta = consulta.where(Consumo.producto_id == producto_id)
    return db.scalars(consulta.options(selectinload(Consumo.producto)).limit(limite)).all()
