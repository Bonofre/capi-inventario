from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query

from .. import analisis
from ..deps import DB, UsuarioActual
from ..mes import mes_de, sumar_meses
from ..schemas import (
    DuracionProducto,
    LotePorVencer,
    MesHistorial,
    Mes,
    Prediccion,
    ResumenMes,
    SugerenciaReceta,
)

router = APIRouter(prefix="/analisis", tags=["análisis"])


@router.get("/resumen", response_model=ResumenMes)
def resumen(db: DB, _: UsuarioActual, mes: Mes | None = None):
    """Cuánto se gastó en el mes, en qué, comparado con el mes anterior y cuentas por pagar. Por defecto, el mes actual."""
    return analisis.resumen_mes(db, mes or mes_de(date.today()))


@router.get("/historial", response_model=list[MesHistorial])
def historial(db: DB, _: UsuarioActual, meses: Annotated[int, Query(ge=1, le=36)] = 6, hasta: Mes | None = None):
    """Gasto mes a mes, para gráficos."""
    return analisis.historial(db, meses, hasta or mes_de(date.today()))


@router.get("/por-vencer", response_model=list[LotePorVencer])
def por_vencer(db: DB, _: UsuarioActual, dias: Annotated[int, Query(ge=0, le=90)] = 7):
    """Lotes que vencen en los próximos `dias` días, incluidos los ya vencidos que siguen en casa."""
    return analisis.por_vencer(db, dias, date.today())


@router.get("/duracion", response_model=list[DuracionProducto])
def duracion(db: DB, _: UsuarioActual):
    """Cuánto dura cada producto, cuándo se acaba y cuánto se gasta en él al mes. Primero lo que se acaba antes."""
    return analisis.duracion(db, date.today())


@router.get("/prediccion", response_model=Prediccion)
def prediccion(db: DB, _: UsuarioActual, mes: Mes | None = None):
    """Qué comprar y qué no para el mes indicado (por defecto el siguiente), y cuánto se estima gastar."""
    hoy = date.today()
    return analisis.prediccion(db, mes or sumar_meses(mes_de(hoy), 1), hoy)


@router.get("/recetas", response_model=list[SugerenciaReceta])
def recetas(db: DB, _: UsuarioActual, dias: Annotated[int, Query(ge=0, le=30)] = 5):
    """Recetas ordenadas para aprovechar lo que vence en los próximos `dias` días."""
    return analisis.sugerir_recetas(db, date.today(), dias)
