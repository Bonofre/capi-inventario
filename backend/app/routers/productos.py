from fastapi import APIRouter, HTTPException, status
from sqlalchemy import exists, select
from sqlalchemy.exc import IntegrityError

from .. import catalogo
from ..deps import DB, Admin, UsuarioActual
from ..inventario import proximo_vencimiento_por_producto, stock_por_producto
from ..models import Categoria, CompraItem, Consumo, Producto
from ..schemas import ProductoCrear, ProductoEditar, ProductoOut, SugerenciaCatalogo

router = APIRouter(prefix="/productos", tags=["productos e inventario"])


def _con_stock(db: DB, productos: list[Producto]) -> list[ProductoOut]:
    stock = stock_por_producto(db)
    vence = proximo_vencimiento_por_producto(db)
    return [
        ProductoOut.model_validate(p).model_copy(
            update={"stock": stock.get(p.id, 0), "proximo_vencimiento": vence.get(p.id)}
        )
        for p in productos
    ]


def _obtener(db: DB, producto_id: int) -> Producto:
    producto = db.get(Producto, producto_id)
    if not producto:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Producto no encontrado")
    return producto


def _guardar(db: DB, producto: Producto) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe un producto con ese nombre o código de barra")
    db.refresh(producto)


@router.get("", response_model=list[ProductoOut])
def listar(db: DB, _: UsuarioActual, categoria: Categoria | None = None, buscar: str | None = None):
    consulta = select(Producto).order_by(Producto.nombre)
    if categoria:
        consulta = consulta.where(Producto.categoria == categoria)
    if buscar:
        consulta = consulta.where(Producto.nombre.ilike(f"%{buscar}%"))
    return _con_stock(db, list(db.scalars(consulta)))


@router.get("/codigo/{codigo_barra}", response_model=ProductoOut)
def por_codigo_barra(db: DB, _: UsuarioActual, codigo_barra: str):
    """Para el escáner de la app: busca el producto por su código de barra."""
    producto = db.scalar(select(Producto).where(Producto.codigo_barra == codigo_barra))
    if not producto:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No hay un producto con ese código")
    return _con_stock(db, [producto])[0]


@router.get("/catalogo/{codigo_barra}", response_model=SugerenciaCatalogo)
def sugerencia_catalogo(db: DB, _: UsuarioActual, codigo_barra: str):
    """Para un código que aún no está en la casa: nombre, categoría y vencimiento sugeridos."""
    sugerencia = catalogo.buscar(db, codigo_barra)
    if not sugerencia:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "El código no está en el catálogo")
    return sugerencia


@router.get("/{producto_id}", response_model=ProductoOut)
def obtener(db: DB, _: UsuarioActual, producto_id: int):
    return _con_stock(db, [_obtener(db, producto_id)])[0]


@router.post("", response_model=ProductoOut, status_code=status.HTTP_201_CREATED)
def crear(db: DB, _: UsuarioActual, datos: ProductoCrear):
    producto = Producto(**datos.model_dump())
    db.add(producto)
    _guardar(db, producto)
    return _con_stock(db, [producto])[0]


@router.patch("/{producto_id}", response_model=ProductoOut)
def editar(db: DB, _: UsuarioActual, producto_id: int, datos: ProductoEditar):
    producto = _obtener(db, producto_id)
    for campo, valor in datos.model_dump(exclude_unset=True).items():
        setattr(producto, campo, valor)
    _guardar(db, producto)
    return _con_stock(db, [producto])[0]


@router.delete("/{producto_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar(db: DB, _: Admin, producto_id: int):
    producto = _obtener(db, producto_id)
    tiene_historial = db.scalar(
        select(
            exists().where(CompraItem.producto_id == producto_id)
            | exists().where(Consumo.producto_id == producto_id)
        )
    )
    if tiene_historial:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "El producto tiene compras o consumos registrados; no se puede borrar"
        )
    db.delete(producto)
    db.commit()
