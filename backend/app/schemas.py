from datetime import date, datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from .models import Categoria, MotivoConsumo, Rol, TipoServicio

Mes = Annotated[str, Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$", examples=["2026-10"])]
Positivo = Annotated[float, Field(gt=0)]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Usuarios y sesión ---

class UsuarioCrear(BaseModel):
    nombre: str = Field(min_length=1, max_length=80)
    email: EmailStr
    password: str = Field(min_length=6)
    rol: Rol = Rol.miembro


class UsuarioOut(ORM):
    id: int
    nombre: str
    email: str
    rol: Rol


class EstadoSesion(BaseModel):
    hay_usuarios: bool


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioOut


# --- Productos ---

class ProductoBase(BaseModel):
    nombre: str = Field(min_length=1, max_length=120)
    categoria: Categoria = Categoria.otros
    unidad: str = "unidad"
    codigo_barra: str | None = None
    stock_minimo: float = Field(default=0, ge=0)
    perecible: bool = False


class ProductoCrear(ProductoBase):
    pass


class ProductoEditar(BaseModel):
    nombre: str | None = None
    categoria: Categoria | None = None
    unidad: str | None = None
    codigo_barra: str | None = None
    stock_minimo: float | None = Field(default=None, ge=0)
    perecible: bool | None = None


class ProductoOut(ProductoBase, ORM):
    id: int
    stock: float = 0
    proximo_vencimiento: date | None = None


class SugerenciaCatalogo(ORM):
    """Datos para llenar el formulario de un producto nuevo; la familia los revisa antes de guardar."""

    codigo: str
    nombre: str
    marca: str | None = None
    cantidad: str | None = None
    categoria: Categoria
    perecible: bool


# --- Compras ---

class CompraItemCrear(BaseModel):
    producto_id: int
    cantidad: Positivo
    precio_unitario: float = Field(ge=0)
    fecha_vencimiento: date | None = None


class CompraCrear(BaseModel):
    fecha: date
    tienda: str | None = None
    nota: str | None = None
    items: list[CompraItemCrear] = Field(min_length=1)


class CompraItemOut(ORM):
    id: int
    producto_id: int
    producto: str = Field(validation_alias="producto_nombre")
    cantidad: float
    precio_unitario: float
    subtotal: float
    fecha_vencimiento: date | None
    cantidad_restante: float


class CompraOut(ORM):
    id: int
    fecha: date
    tienda: str | None
    nota: str | None
    usuario_id: int
    total: float
    items: list[CompraItemOut]


# --- Consumos ---

class ConsumoCrear(BaseModel):
    producto_id: int
    cantidad: Positivo
    motivo: MotivoConsumo = MotivoConsumo.consumido
    fecha: date | None = None
    lote_id: int | None = Field(
        default=None, description="Lote específico (ítem de compra). Si no se indica, sale primero lo que vence antes."
    )


class ConsumoOut(ORM):
    id: int
    producto_id: int
    producto: str = Field(validation_alias="producto_nombre")
    fecha: date
    cantidad: float
    motivo: MotivoConsumo
    costo: float
    usuario_id: int


# --- Servicios (luz, agua, gas, internet, teléfono) ---

class PagoServicioCrear(BaseModel):
    tipo: TipoServicio
    proveedor: str | None = None
    periodo: Mes
    monto: float = Field(ge=0)
    consumo: float | None = Field(default=None, ge=0)
    unidad_consumo: str | None = None
    fecha_limite: date | None = None
    pagado: bool = False
    fecha_pago: date | None = None


class PagoServicioEditar(BaseModel):
    proveedor: str | None = None
    monto: float | None = Field(default=None, ge=0)
    consumo: float | None = Field(default=None, ge=0)
    unidad_consumo: str | None = None
    fecha_limite: date | None = None
    pagado: bool | None = None
    fecha_pago: date | None = None


class PagoServicioOut(PagoServicioCrear, ORM):
    id: int
    monto: float
    usuario_id: int


# --- Recetas ---

class IngredienteCrear(BaseModel):
    producto_id: int
    cantidad: Positivo


class RecetaCrear(BaseModel):
    nombre: str = Field(min_length=1, max_length=120)
    instrucciones: str | None = None
    porciones: int | None = Field(default=None, gt=0)
    ingredientes: list[IngredienteCrear] = Field(min_length=1)


class IngredienteOut(ORM):
    producto_id: int
    producto: str = Field(validation_alias="producto_nombre")
    cantidad: float


class RecetaOut(ORM):
    id: int
    nombre: str
    instrucciones: str | None
    porciones: int | None
    ingredientes: list[IngredienteOut]


# --- Análisis ---

class MontoPorClave(BaseModel):
    clave: str
    monto: float


class ResumenMes(BaseModel):
    mes: str
    total: float
    total_compras: float
    total_servicios: float
    total_desperdicio: float = Field(description="Valor de lo que se venció o se botó en el mes")
    mes_anterior_total: float
    variacion_pct: float | None = Field(description="Cambio vs. el mes anterior; null si el mes anterior fue 0")
    por_categoria: list[MontoPorClave]
    por_servicio: list[MontoPorClave]
    top_productos: list[MontoPorClave]
    servicios_pendientes: list[PagoServicioOut]


class MesHistorial(BaseModel):
    mes: str
    total: float
    compras: float
    servicios: float
    desperdicio: float
    por_categoria: dict[str, float]


class LotePorVencer(BaseModel):
    lote_id: int
    producto_id: int
    producto: str
    cantidad_restante: float
    fecha_vencimiento: date
    dias_restantes: int = Field(description="Negativo si ya venció")


class DuracionProducto(BaseModel):
    producto_id: int
    producto: str
    categoria: Categoria
    unidad: str
    consumo_diario: float
    dias_que_dura_una_compra: float | None
    stock_actual: float
    dias_restantes: float | None
    se_acaba_aprox: date | None
    gasto_mensual_promedio: float


class ProductoAComprar(BaseModel):
    producto_id: int
    producto: str
    categoria: Categoria
    unidad: str
    consumo_mensual_estimado: float
    stock_util: float = Field(description="Stock que seguirá vigente al empezar el mes")
    cantidad_sugerida: float
    costo_estimado: float
    tasa_desperdicio: float
    confianza: str = Field(description="alta, media o baja según cuántos días de datos hay")
    nota: str | None = None


class NoComprar(BaseModel):
    producto_id: int
    producto: str
    motivo: str


class Prediccion(BaseModel):
    mes: str
    comprar: list[ProductoAComprar]
    no_comprar: list[NoComprar]
    servicios_estimados: list[MontoPorClave]
    total_compras_estimado: float
    total_servicios_estimado: float
    total_estimado: float


class SugerenciaReceta(BaseModel):
    receta_id: int
    nombre: str
    se_puede_preparar: bool
    usa_por_vencer: list[str]
    faltantes: list[str]
    puntaje: float


# --- Seguridad (cámara) ---

class EventoSeguridadOut(ORM):
    id: int
    momento: datetime
    tipo: str
    confianza: float | None
    tiene_video: bool


class EstadoCamara(BaseModel):
    conectada: bool  # el servicio de la cámara responde
    camara: bool = False  # hay imagen
    movimiento: bool = False
    grabando: bool = False


class ResumenSeguridad(BaseModel):
    movimientos: int  # movimientos desde la hora pedida (el inicio del día, en la hora del celular)
    total: int  # grabaciones guardadas
    ultimo: datetime | None


class TokenMedio(BaseModel):
    """Para <img> y <video>, que no pueden mandar el encabezado Authorization."""

    token: str
