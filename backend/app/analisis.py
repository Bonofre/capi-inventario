"""Análisis de gastos y consumo.

Las estimaciones son promedios simples sobre los últimos `VENTANA_DIAS` días: con los
datos de una familia eso es más estable y fácil de explicar que un modelo estadístico.
"""

import math
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .inventario import stock_por_producto
from .mes import dias_del_mes, rango_mes, sumar_meses
from .models import (
    Compra,
    CompraItem,
    Consumo,
    MotivoConsumo,
    PagoServicio,
    Producto,
    Receta,
    RecetaIngrediente,
)
from .schemas import (
    DuracionProducto,
    LotePorVencer,
    MesHistorial,
    MontoPorClave,
    NoComprar,
    PagoServicioOut,
    Prediccion,
    ProductoAComprar,
    ResumenMes,
    SugerenciaReceta,
)

VENTANA_DIAS = 90
DESPERDICIO_ALTO = 0.25  # si se bota 1 de cada 4, conviene comprar menos


def _ordenado(montos: dict[str, float], limite: int | None = None) -> list[MontoPorClave]:
    filas = sorted(montos.items(), key=lambda kv: kv[1], reverse=True)[:limite]
    return [MontoPorClave(clave=k, monto=round(v, 2)) for k, v in filas]


# --- Gasto por mes ---

@dataclass
class _GastoMes:
    compras_por_categoria: dict[str, float]
    compras_por_producto: dict[str, float]
    servicios: list[PagoServicio]
    desperdicio: float

    @property
    def compras(self) -> float:
        return sum(self.compras_por_categoria.values())

    @property
    def total_servicios(self) -> float:
        return sum(float(s.monto) for s in self.servicios)

    @property
    def total(self) -> float:
        return self.compras + self.total_servicios


def _gasto_mes(db: Session, mes: str) -> _GastoMes:
    inicio, fin = rango_mes(mes)
    items = db.scalars(
        select(CompraItem)
        .join(Compra)
        .where(Compra.fecha >= inicio, Compra.fecha < fin)
        .options(selectinload(CompraItem.producto))
    )
    por_categoria: dict[str, float] = defaultdict(float)
    por_producto: dict[str, float] = defaultdict(float)
    for item in items:
        por_categoria[item.producto.categoria.value] += item.subtotal
        por_producto[item.producto.nombre] += item.subtotal

    desperdicio = db.scalar(
        select(func.coalesce(func.sum(Consumo.costo), 0)).where(
            Consumo.fecha >= inicio, Consumo.fecha < fin, Consumo.motivo != MotivoConsumo.consumido
        )
    )
    servicios = list(db.scalars(select(PagoServicio).where(PagoServicio.periodo == mes)))
    return _GastoMes(dict(por_categoria), dict(por_producto), servicios, float(desperdicio))


def resumen_mes(db: Session, mes: str) -> ResumenMes:
    actual = _gasto_mes(db, mes)
    anterior = _gasto_mes(db, sumar_meses(mes, -1))

    por_servicio: dict[str, float] = defaultdict(float)
    for s in actual.servicios:
        por_servicio[s.tipo.value] += float(s.monto)

    return ResumenMes(
        mes=mes,
        total=round(actual.total, 2),
        total_compras=round(actual.compras, 2),
        total_servicios=round(actual.total_servicios, 2),
        total_desperdicio=round(actual.desperdicio, 2),
        mes_anterior_total=round(anterior.total, 2),
        variacion_pct=round((actual.total - anterior.total) / anterior.total * 100, 1) if anterior.total else None,
        por_categoria=_ordenado(actual.compras_por_categoria),
        por_servicio=_ordenado(por_servicio),
        top_productos=_ordenado(actual.compras_por_producto, limite=10),
        servicios_pendientes=[PagoServicioOut.model_validate(s) for s in actual.servicios if not s.pagado],
    )


def historial(db: Session, meses: int, hasta: str) -> list[MesHistorial]:
    filas = []
    for i in range(meses - 1, -1, -1):
        mes = sumar_meses(hasta, -i)
        gasto = _gasto_mes(db, mes)
        filas.append(
            MesHistorial(
                mes=mes,
                total=round(gasto.total, 2),
                compras=round(gasto.compras, 2),
                servicios=round(gasto.total_servicios, 2),
                desperdicio=round(gasto.desperdicio, 2),
                por_categoria={k: round(v, 2) for k, v in gasto.compras_por_categoria.items()},
            )
        )
    return filas


# --- Vencimientos ---

def por_vencer(db: Session, dias: int, hoy: date) -> list[LotePorVencer]:
    lotes = db.scalars(
        select(CompraItem)
        .where(
            CompraItem.cantidad_restante > 0,
            CompraItem.fecha_vencimiento.is_not(None),
            CompraItem.fecha_vencimiento <= hoy + timedelta(days=dias),
        )
        .options(selectinload(CompraItem.producto))
        .order_by(CompraItem.fecha_vencimiento)
    )
    return [
        LotePorVencer(
            lote_id=lote.id,
            producto_id=lote.producto_id,
            producto=lote.producto.nombre,
            cantidad_restante=lote.cantidad_restante,
            fecha_vencimiento=lote.fecha_vencimiento,
            dias_restantes=(lote.fecha_vencimiento - hoy).days,
        )
        for lote in lotes
    ]


# --- Consumo por producto ---

@dataclass
class _Estadistica:
    producto: Producto
    dias_datos: int
    consumido: float
    desperdiciado: float
    costo_desperdicio: float
    gasto: float
    cantidad_promedio_compra: float
    ultimo_precio: float

    @property
    def consumo_diario(self) -> float:
        return self.consumido / self.dias_datos

    @property
    def tasa_desperdicio(self) -> float:
        salida = self.consumido + self.desperdiciado
        return self.desperdiciado / salida if salida else 0.0

    @property
    def confianza(self) -> str:
        if self.dias_datos >= 60:
            return "alta"
        return "media" if self.dias_datos >= 30 else "baja"


def _estadisticas(db: Session, hoy: date) -> list[_Estadistica]:
    desde = hoy - timedelta(days=VENTANA_DIAS - 1)

    primera_compra = dict(
        db.execute(
            select(CompraItem.producto_id, func.min(Compra.fecha)).join(Compra).group_by(CompraItem.producto_id)
        ).all()
    )
    if not primera_compra:
        return []

    salidas: dict[tuple[int, bool], tuple[float, float]] = {}
    for producto_id, motivo, cantidad, costo in db.execute(
        select(Consumo.producto_id, Consumo.motivo, func.sum(Consumo.cantidad), func.sum(Consumo.costo))
        .where(Consumo.fecha >= desde, Consumo.fecha <= hoy)
        .group_by(Consumo.producto_id, Consumo.motivo)
    ):
        clave = (producto_id, motivo == MotivoConsumo.consumido)
        previo = salidas.get(clave, (0.0, 0.0))
        salidas[clave] = (previo[0] + float(cantidad), previo[1] + float(costo))

    compras: dict[int, list[CompraItem]] = defaultdict(list)
    for item in db.scalars(
        select(CompraItem).join(Compra).where(Compra.fecha >= desde, Compra.fecha <= hoy).order_by(Compra.fecha)
    ):
        compras[item.producto_id].append(item)

    ultimo_precio = {}
    for producto_id, precio in db.execute(
        select(CompraItem.producto_id, CompraItem.precio_unitario).join(Compra).order_by(Compra.fecha, CompraItem.id)
    ):
        ultimo_precio[producto_id] = float(precio)  # queda el más reciente

    productos = db.scalars(select(Producto).where(Producto.id.in_(primera_compra.keys())))
    resultado = []
    for producto in productos:
        dias = min(VENTANA_DIAS, max(1, (hoy - primera_compra[producto.id]).days + 1))
        items = compras.get(producto.id, [])
        consumido = salidas.get((producto.id, True), (0.0, 0.0))[0]
        desperdiciado, costo_desp = salidas.get((producto.id, False), (0.0, 0.0))
        resultado.append(
            _Estadistica(
                producto=producto,
                dias_datos=dias,
                consumido=consumido,
                desperdiciado=desperdiciado,
                costo_desperdicio=costo_desp,
                gasto=sum(i.subtotal for i in items),
                cantidad_promedio_compra=sum(i.cantidad for i in items) / len(items) if items else 0.0,
                ultimo_precio=ultimo_precio.get(producto.id, 0.0),
            )
        )
    return resultado


def duracion(db: Session, hoy: date) -> list[DuracionProducto]:
    stock = stock_por_producto(db, vigente_desde=hoy)
    filas = []
    for e in _estadisticas(db, hoy):
        diario = e.consumo_diario
        actual = stock.get(e.producto.id, 0.0)
        restantes = actual / diario if diario else None
        filas.append(
            DuracionProducto(
                producto_id=e.producto.id,
                producto=e.producto.nombre,
                categoria=e.producto.categoria,
                unidad=e.producto.unidad,
                consumo_diario=round(diario, 3),
                dias_que_dura_una_compra=round(e.cantidad_promedio_compra / diario, 1)
                if diario and e.cantidad_promedio_compra
                else None,
                stock_actual=actual,
                dias_restantes=round(restantes, 1) if restantes is not None else None,
                se_acaba_aprox=hoy + timedelta(days=math.floor(restantes)) if restantes is not None else None,
                gasto_mensual_promedio=round(e.gasto * 30 / e.dias_datos, 2),
            )
        )
    filas.sort(key=lambda f: (f.dias_restantes is None, f.dias_restantes or 0))
    return filas


# --- Predicción del mes ---

def _redondear(cantidad: float, unidad: str) -> float:
    if cantidad < 0.01:
        return 0.0
    return float(math.ceil(cantidad)) if unidad == "unidad" else round(cantidad, 2)


def prediccion(db: Session, mes: str, hoy: date) -> Prediccion:
    inicio, _ = rango_mes(mes)
    dias_mes = dias_del_mes(mes)
    dias_hasta_inicio = max(0, (inicio - hoy).days)
    stock_vigente = stock_por_producto(db, vigente_desde=inicio)
    stock_total = stock_por_producto(db)

    comprar: list[ProductoAComprar] = []
    no_comprar: list[NoComprar] = []
    for e in _estadisticas(db, hoy):
        p = e.producto
        diario = e.consumo_diario
        necesidad = diario * dias_mes
        # lo que quede vigente al empezar el mes, descontando lo que se use de aquí a entonces
        stock_util = max(0.0, stock_vigente.get(p.id, 0.0) - diario * dias_hasta_inicio)
        sugerido = _redondear(max(0.0, necesidad + p.stock_minimo - stock_util), p.unidad)

        motivos = []
        if e.tasa_desperdicio >= DESPERDICIO_ALTO:
            motivos.append(
                f"En los últimos {e.dias_datos} días se venció o botó el {e.tasa_desperdicio:.0%} "
                f"(≈ ${e.costo_desperdicio:,.0f}); compra menos o en envases más chicos"
            )
        if sugerido == 0 and stock_util > 0:
            motivos.append(f"Te alcanza: quedan {stock_util:g} {p.unidad} y se usan ~{necesidad:.1f} al mes")
        if e.consumido == 0 and stock_total.get(p.id, 0) > 0 and e.dias_datos >= 30:
            motivos.append(f"No se ha usado en {e.dias_datos} días y todavía quedan {stock_total[p.id]:g}")

        if motivos and sugerido == 0:
            no_comprar.append(NoComprar(producto_id=p.id, producto=p.nombre, motivo="; ".join(motivos)))
        if sugerido > 0:
            comprar.append(
                ProductoAComprar(
                    producto_id=p.id,
                    producto=p.nombre,
                    categoria=p.categoria,
                    unidad=p.unidad,
                    consumo_mensual_estimado=round(necesidad, 2),
                    stock_util=round(stock_util, 2),
                    cantidad_sugerida=sugerido,
                    costo_estimado=round(sugerido * e.ultimo_precio, 2),
                    tasa_desperdicio=round(e.tasa_desperdicio, 2),
                    confianza=e.confianza,
                    nota="; ".join(motivos) or None,
                )
            )
    comprar.sort(key=lambda c: c.costo_estimado, reverse=True)

    # promedio del total mensual de los últimos 3 meses (un mes puede traer más de una cuenta del mismo tipo)
    montos: dict[str, float] = defaultdict(float)
    meses_con_cuenta: dict[str, set[str]] = defaultdict(set)
    periodos = [sumar_meses(mes, -i) for i in (1, 2, 3)]
    for pago in db.scalars(select(PagoServicio).where(PagoServicio.periodo.in_(periodos))):
        montos[pago.tipo.value] += float(pago.monto)
        meses_con_cuenta[pago.tipo.value].add(pago.periodo)
    estimado_servicios = {tipo: total / len(meses_con_cuenta[tipo]) for tipo, total in montos.items()}

    total_compras = sum(c.costo_estimado for c in comprar)
    total_servicios = sum(estimado_servicios.values())
    return Prediccion(
        mes=mes,
        comprar=comprar,
        no_comprar=no_comprar,
        servicios_estimados=_ordenado(estimado_servicios),
        total_compras_estimado=round(total_compras, 2),
        total_servicios_estimado=round(total_servicios, 2),
        total_estimado=round(total_compras + total_servicios, 2),
    )


# --- Recetas ---

def sugerir_recetas(db: Session, hoy: date, dias_por_vencer: int) -> list[SugerenciaReceta]:
    stock = stock_por_producto(db, vigente_desde=hoy)
    vencen_pronto = {lote.producto_id for lote in por_vencer(db, dias_por_vencer, hoy) if lote.dias_restantes >= 0}

    sugerencias = []
    recetas = db.scalars(
        select(Receta).options(selectinload(Receta.ingredientes).selectinload(RecetaIngrediente.producto))
    )
    for receta in recetas:
        faltantes = [i.producto.nombre for i in receta.ingredientes if stock.get(i.producto_id, 0) < i.cantidad]
        usa = [i.producto.nombre for i in receta.ingredientes if i.producto_id in vencen_pronto]
        disponibles = len(receta.ingredientes) - len(faltantes)
        sugerencias.append(
            SugerenciaReceta(
                receta_id=receta.id,
                nombre=receta.nombre,
                se_puede_preparar=not faltantes,
                usa_por_vencer=usa,
                faltantes=faltantes,
                puntaje=round(2 * len(usa) + disponibles / len(receta.ingredientes), 2),
            )
        )
    sugerencias.sort(key=lambda s: (s.se_puede_preparar, s.puntaje), reverse=True)
    return sugerencias

