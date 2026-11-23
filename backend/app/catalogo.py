"""Catálogo de productos chilenos, sacado de Open Food Facts (licencia ODbL).

El archivo `datos/catalogo.tsv.gz` lo arma `scripts/catalogo/extraer_catalogo.py`. Para cargarlo
(o volver a cargarlo después de regenerarlo), en el servidor:

    docker compose exec api python -m app.catalogo
"""

import csv
import gzip
import re
from pathlib import Path

from sqlalchemy import delete, insert, select
from sqlalchemy.orm import Session

from .models import Categoria, ProductoCatalogo

ARCHIVO = Path(__file__).parent / "datos" / "catalogo.tsv.gz"


def variantes(codigo: str) -> list[str]:
    """El mismo código escrito de las formas en que lo entregan los lectores y Open Food Facts:
    un UPC-A de 12 dígitos también aparece como EAN-13 con un 0 adelante, y al revés."""
    codigo = re.sub(r"\D", "", codigo)
    formas = {codigo, codigo.lstrip("0"), codigo.zfill(13)}
    if len(codigo) == 13 and codigo.startswith("0"):
        formas.add(codigo[1:])
    return [f for f in formas if len(f) >= 8]


def buscar(db: Session, codigo: str) -> ProductoCatalogo | None:
    formas = variantes(codigo)
    if not formas:
        return None
    return db.scalars(select(ProductoCatalogo).where(ProductoCatalogo.codigo.in_(formas))).first()


def cargar(db: Session, archivo: Path = ARCHIVO) -> int:
    """Reemplaza el catálogo entero por el del archivo. No toca los productos de la casa."""
    with gzip.open(archivo, "rt", encoding="utf-8") as f:
        filas = [
            {
                "codigo": fila["codigo"],
                "nombre": fila["nombre"],
                "marca": fila["marca"] or None,
                "cantidad": fila["cantidad"] or None,
                "categoria": Categoria(fila["categoria"]),
                "perecible": fila["perecible"] == "1",
            }
            for fila in csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE)
        ]
    db.execute(delete(ProductoCatalogo))
    db.execute(insert(ProductoCatalogo), filas)
    db.commit()
    return len(filas)


if __name__ == "__main__":
    from .db import Base, SessionLocal, engine

    Base.metadata.create_all(engine)
    with SessionLocal() as sesion:
        print(f"Catálogo cargado: {cargar(sesion)} productos")
