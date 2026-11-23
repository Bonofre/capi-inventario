"""Consultas de stock compartidas por las rutas y el análisis."""

from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import CompraItem


def stock_por_producto(db: Session, vigente_desde: date | None = None) -> dict[int, float]:
    """Cantidad disponible por producto. Con `vigente_desde`, solo cuenta lo que no habrá vencido a esa fecha."""
    consulta = (
        select(CompraItem.producto_id, func.sum(CompraItem.cantidad_restante))
        .where(CompraItem.cantidad_restante > 0)
        .group_by(CompraItem.producto_id)
    )
    if vigente_desde:
        consulta = consulta.where(
            (CompraItem.fecha_vencimiento.is_(None)) | (CompraItem.fecha_vencimiento >= vigente_desde)
        )
    return {producto_id: float(total) for producto_id, total in db.execute(consulta)}


def proximo_vencimiento_por_producto(db: Session) -> dict[int, date]:
    consulta = (
        select(CompraItem.producto_id, func.min(CompraItem.fecha_vencimiento))
        .where(CompraItem.cantidad_restante > 0, CompraItem.fecha_vencimiento.is_not(None))
        .group_by(CompraItem.producto_id)
    )
    return dict(db.execute(consulta).all())


def lotes_disponibles(db: Session, producto_id: int) -> list[CompraItem]:
    """Lotes con stock, ordenados para que salga primero lo que vence antes (los sin vencimiento al final)."""
    return list(
        db.scalars(
            select(CompraItem)
            .where(CompraItem.producto_id == producto_id, CompraItem.cantidad_restante > 0)
            .order_by(CompraItem.fecha_vencimiento.is_(None), CompraItem.fecha_vencimiento, CompraItem.id)
        )
    )
