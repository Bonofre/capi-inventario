import enum
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, Enum, Float, ForeignKey, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class Rol(str, enum.Enum):
    admin = "admin"
    miembro = "miembro"


class Categoria(str, enum.Enum):
    alimentos = "alimentos"
    bebidas = "bebidas"
    aseo = "aseo"  # aseo personal: shampoo, pasta de dientes...
    limpieza = "limpieza"  # limpieza de la casa
    ropa = "ropa"
    utiles = "utiles"  # útiles escolares y de oficina
    mascotas = "mascotas"
    otros = "otros"


class TipoServicio(str, enum.Enum):
    luz = "luz"
    agua = "agua"
    gas = "gas"
    internet = "internet"
    telefono = "telefono"
    otro = "otro"


class MotivoConsumo(str, enum.Enum):
    consumido = "consumido"
    vencido = "vencido"
    desechado = "desechado"  # se botó por otro motivo (se echó a perder, se rompió...)


class Usuario(Base):
    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(80))
    email: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(100))
    rol: Mapped[Rol] = mapped_column(Enum(Rol), default=Rol.miembro)
    creado_en: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class Producto(Base):
    __tablename__ = "productos"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(120), unique=True)
    categoria: Mapped[Categoria] = mapped_column(Enum(Categoria), default=Categoria.otros)
    unidad: Mapped[str] = mapped_column(String(20), default="unidad")  # unidad, kg, lt...
    codigo_barra: Mapped[str | None] = mapped_column(String(50), unique=True)
    stock_minimo: Mapped[float] = mapped_column(Float, default=0)
    perecible: Mapped[bool] = mapped_column(Boolean, default=False)
    creado_en: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    lotes: Mapped[list["CompraItem"]] = relationship(back_populates="producto")


class Compra(Base):
    __tablename__ = "compras"

    id: Mapped[int] = mapped_column(primary_key=True)
    fecha: Mapped[date] = mapped_column(Date, index=True)
    tienda: Mapped[str | None] = mapped_column(String(80))
    nota: Mapped[str | None] = mapped_column(Text)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))

    items: Mapped[list["CompraItem"]] = relationship(
        back_populates="compra", cascade="all, delete-orphan"
    )

    @property
    def total(self) -> float:
        return sum(item.subtotal for item in self.items)


class CompraItem(Base):
    """Cada ítem comprado es también un lote del inventario, con su propio vencimiento."""

    __tablename__ = "compra_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    compra_id: Mapped[int] = mapped_column(ForeignKey("compras.id", ondelete="CASCADE"))
    producto_id: Mapped[int] = mapped_column(ForeignKey("productos.id"), index=True)
    cantidad: Mapped[float] = mapped_column(Float)
    precio_unitario: Mapped[float] = mapped_column(Numeric(12, 2))
    fecha_vencimiento: Mapped[date | None] = mapped_column(Date, index=True)
    cantidad_restante: Mapped[float] = mapped_column(Float)

    compra: Mapped[Compra] = relationship(back_populates="items")
    producto: Mapped[Producto] = relationship(back_populates="lotes")

    @property
    def subtotal(self) -> float:
        return self.cantidad * float(self.precio_unitario)

    @property
    def producto_nombre(self) -> str:
        return self.producto.nombre


class Consumo(Base):
    """Salida del inventario: lo que se usó, se venció o se botó."""

    __tablename__ = "consumos"

    id: Mapped[int] = mapped_column(primary_key=True)
    producto_id: Mapped[int] = mapped_column(ForeignKey("productos.id"), index=True)
    fecha: Mapped[date] = mapped_column(Date, index=True)
    cantidad: Mapped[float] = mapped_column(Float)
    motivo: Mapped[MotivoConsumo] = mapped_column(Enum(MotivoConsumo))
    costo: Mapped[float] = mapped_column(Numeric(12, 2), default=0)  # valor de lo que salió, según el precio de cada lote
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))

    producto: Mapped[Producto] = relationship()

    @property
    def producto_nombre(self) -> str:
        return self.producto.nombre


class PagoServicio(Base):
    __tablename__ = "pagos_servicios"

    id: Mapped[int] = mapped_column(primary_key=True)
    tipo: Mapped[TipoServicio] = mapped_column(Enum(TipoServicio))
    proveedor: Mapped[str | None] = mapped_column(String(80))
    periodo: Mapped[str] = mapped_column(String(7), index=True)  # "YYYY-MM"
    monto: Mapped[float] = mapped_column(Numeric(12, 2))
    consumo: Mapped[float | None] = mapped_column(Float)  # kWh, m³...
    unidad_consumo: Mapped[str | None] = mapped_column(String(10))
    fecha_limite: Mapped[date | None] = mapped_column(Date)
    pagado: Mapped[bool] = mapped_column(Boolean, default=False)
    fecha_pago: Mapped[date | None] = mapped_column(Date)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))


class Receta(Base):
    __tablename__ = "recetas"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(120))
    instrucciones: Mapped[str | None] = mapped_column(Text)
    porciones: Mapped[int | None]

    ingredientes: Mapped[list["RecetaIngrediente"]] = relationship(
        back_populates="receta", cascade="all, delete-orphan"
    )


class RecetaIngrediente(Base):
    __tablename__ = "receta_ingredientes"

    id: Mapped[int] = mapped_column(primary_key=True)
    receta_id: Mapped[int] = mapped_column(ForeignKey("recetas.id", ondelete="CASCADE"))
    producto_id: Mapped[int] = mapped_column(ForeignKey("productos.id"))
    cantidad: Mapped[float] = mapped_column(Float)

    receta: Mapped[Receta] = relationship(back_populates="ingredientes")
    producto: Mapped[Producto] = relationship()

    @property
    def producto_nombre(self) -> str:
        return self.producto.nombre


class EventoSeguridad(Base):
    """Movimiento detectado por la cámara, con su grabación. Lo escribe el servicio `camara`."""

    __tablename__ = "eventos_seguridad"

    id: Mapped[int] = mapped_column(primary_key=True)
    momento: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    tipo: Mapped[str] = mapped_column(String(30), default="movimiento")
    confianza: Mapped[float | None] = mapped_column(Float)  # 0 a 1: qué parte de la imagen se movió
    archivo: Mapped[str | None] = mapped_column(String(60), unique=True)  # YYYYMMDD_HHMMSS.mp4 (hora UTC)

    @property
    def tiene_video(self) -> bool:
        return bool(self.archivo)


class ProductoCatalogo(Base):
    """Producto chileno de Open Food Facts: sugiere los datos al escanear un código que aún no está en la casa.
    Se carga con `python -m app.catalogo` (ver ese módulo)."""

    __tablename__ = "catalogo"

    codigo: Mapped[str] = mapped_column(String(14), primary_key=True)
    nombre: Mapped[str] = mapped_column(String(120))  # ya trae la marca y la cantidad: "Zucaritas Kellogg's 450 g"
    marca: Mapped[str | None] = mapped_column(String(120))
    cantidad: Mapped[str | None] = mapped_column(String(30))
    categoria: Mapped[Categoria] = mapped_column(Enum(Categoria), default=Categoria.alimentos)
    perecible: Mapped[bool] = mapped_column(Boolean, default=False)
