from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from ..deps import DB, UsuarioActual
from ..models import Producto, Receta, RecetaIngrediente
from ..schemas import RecetaCrear, RecetaOut

router = APIRouter(prefix="/recetas", tags=["recetas"])

_con_ingredientes = selectinload(Receta.ingredientes).selectinload(RecetaIngrediente.producto)


@router.get("", response_model=list[RecetaOut])
def listar(db: DB, _: UsuarioActual):
    return db.scalars(select(Receta).options(_con_ingredientes).order_by(Receta.nombre)).all()


@router.post("", response_model=RecetaOut, status_code=status.HTTP_201_CREATED)
def crear(db: DB, _: UsuarioActual, datos: RecetaCrear):
    ids = {i.producto_id for i in datos.ingredientes}
    if faltan := ids - set(db.scalars(select(Producto.id).where(Producto.id.in_(ids)))):
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Productos no encontrados: {sorted(faltan)}")

    receta = Receta(
        nombre=datos.nombre,
        instrucciones=datos.instrucciones,
        porciones=datos.porciones,
        ingredientes=[RecetaIngrediente(**i.model_dump()) for i in datos.ingredientes],
    )
    db.add(receta)
    db.commit()
    return db.scalar(select(Receta).where(Receta.id == receta.id).options(_con_ingredientes))


@router.delete("/{receta_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar(db: DB, _: UsuarioActual, receta_id: int):
    receta = db.get(Receta, receta_id)
    if not receta:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Receta no encontrada")
    db.delete(receta)
    db.commit()
