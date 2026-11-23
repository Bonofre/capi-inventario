"""Arma el catálogo de productos chilenos a partir de la descarga completa de Open Food Facts.

Toma los productos que se venden en Chile o que tienen código 780 (fabricados en Chile),
corrige lo más común (marcas escritas de varias formas, nombres en MAYÚSCULAS, cantidades
en mil formatos) y deja un archivo chico que la API carga en la tabla `catalogo`.

Uso (en el PC, ~1 minuto):
    python3 scripts/catalogo/extraer_catalogo.py ~/Descargas/en.openfoodfacts.org.products.csv

Datos de Open Food Facts, licencia ODbL: https://world.openfoodfacts.org
"""

import gzip
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

SALIDA = Path(__file__).resolve().parents[2] / "backend" / "app" / "datos" / "catalogo.tsv.gz"
COLUMNAS = ("code", "product_name", "brands", "quantity", "categories_tags", "countries_tags")

# Marcas que el conteo no deja bien solo (la forma más usada también puede estar mal escrita)
MARCAS = {
    "kellogs": "Kellogg's",
    "kelloggs": "Kellogg's",
    "nestle": "Nestlé",
    "cocacola": "Coca-Cola",
    "enlinea": "En Línea",
    "lider": "Líder",
    "tottus": "Tottus",
    "jumbo": "Jumbo",
    "unimarc": "Unimarc",
    "acuenta": "Acuenta",
    "mccormick": "McCormick",
    "mcdonalds": "McDonald's",
    "mms": "M&M's",
    "pf": "PF",
    "ccu": "CCU",
    "watts": "Watt's",
    "recetadelabuelo": "Receta del Abuelo",
    "lays": "Lay's",
}

UNIDADES = {
    "g": "g", "gr": "g", "grs": "g", "gramo": "g", "gramos": "g",
    "kg": "kg", "kgs": "kg", "kilo": "kg", "kilos": "kg",
    "ml": "ml", "cc": "ml", "cl": "cl",
    "l": "L", "lt": "L", "lts": "L", "litro": "L", "litros": "L",
    "un": "un", "u": "un", "unid": "un", "unidad": "un", "unidades": "un",
}
CANTIDAD = re.compile(
    r"(?<![\w.,])(\d+(?:[.,]\d+)?)\s*(" + "|".join(sorted(UNIDADES, key=len, reverse=True)) + r")\.?(?![a-z])",
    re.IGNORECASE,
)

# Del más específico al más general: gana la primera regla que calza
CATEGORIAS_OFF = [
    ("mascotas", ("en:pet-food", "en:dog-food", "en:cat-food", "en:pet")),
    ("alimentos", ("en:dairies", "en:lacteos", "en:milks", "en:yogurts", "en:yogures")),
    ("bebidas", ("en:beverages", "en:bebidas", "en:waters", "en:sodas", "en:juices", "en:alcoholic-beverages")),
]
CATEGORIAS_NOMBRE = [
    ("mascotas", r"\b(perros?|gatos?|cachorros?|mascotas?|dog|cat|pedigree|whiskas|dog chow|cat chow)\b"),
    ("limpieza", r"\b(detergente|cloro|lavalozas?|lavavajillas|limpia\w*|lavaplatos|suavizante|desinfectante|lustramuebles|cera para pisos?|toallas? (de )?papel|servilletas|bolsas? de basura)\b"),
    ("aseo", r"\b(shampoo|champ[uú]|acondicionador|pasta dental|cepillo dental|desodorante|jab[oó]n|papel higi[eé]nico)\b"),
    ("bebidas", r"\b(bebida|jugo|n[eé]ctar|agua|gaseosa|cerveza|vino|pisco|t[eé] helado|energ[eé]tica|isot[oó]nica|soda|vinos?|vin|powerade|gatorade|coca-cola|sprite|fanta|pepsi|bilz|kem|red bull|monster energy|espumante|reserva|reserve|cabernet|carm[eé]n[eè]re|merlot|sauvignon|chardonnay|syrah)\b"),
]
# "Tiene fecha de vencimiento" en el formulario: lo que se echa a perder pronto
PERECIBLES = (
    "en:dairies", "en:lacteos", "en:milks", "en:yogurts", "en:yogures", "en:cheeses", "en:meats", "en:fishes",
    "en:seafood", "en:eggs", "en:breads", "en:fresh-foods", "en:refrigerated-foods", "en:sausages", "en:hams",
)
PERECIBLES_NOMBRE = re.compile(r"\b(leche|yogh?urt?|yogur|quesillo|queso|jam[oó]n|vienesas?|carne|pollo|pavo|salm[oó]n|pescado|longaniza|chorizo|mortadela|salchichas?|pan|huevos?|crema|mantequilla|postre l[aá]cteo|kefir)\b", re.I)
# "Doritos sabor queso" o la leche en polvo no se echan a perder como el queso o la leche
NO_PERECIBLES = re.compile(r"\b(sabor|en polvo|condensada|galletas?|chips|snacks?|papas fritas|crackers?|ramitas|sufl[eé]s?|nachos)\b", re.I)


def clave(texto: str) -> str:
    """Para comparar: sin tildes, sin mayúsculas, sin espacios ni signos."""
    sin_tildes = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", sin_tildes.lower())


def limpiar_espacios(texto: str) -> str:
    return re.sub(r"\s+", " ", texto.replace("’", "'")).strip(" -,.;")


def arreglar_mayusculas(texto: str) -> str:
    """'ZUCARITAS CHOCOLATE' -> 'Zucaritas chocolate'; 'zucaritas' -> 'Zucaritas'."""
    letras = [c for c in texto if c.isalpha()]
    mayusculas = sum(c.isupper() for c in letras)
    # También "SALSA DE TOMATES italiana": casi todo en mayúsculas cuenta como gritado
    if letras and (mayusculas / len(letras) > 0.6 or mayusculas == 0):
        texto = texto.lower()
    return texto[:1].upper() + texto[1:]


def formato_numero(numero: str, unidad: str) -> str:
    # En Chile "1.000 g" es mil gramos, no uno
    if re.fullmatch(r"\d{1,3}\.\d{3}", numero) and unidad in ("g", "ml"):
        numero = numero.replace(".", "")
    numero = numero.replace(".", ",")
    return re.sub(r",0+$", "", numero)


def normalizar_cantidad(texto: str) -> str:
    """'400g', '1 Litro', '12 g / 0.4 oz' -> '400 g', '1 L', '12 g'. Si no se entiende, vacía."""
    m = CANTIDAD.search(texto)
    if not m:
        return ""
    unidad = UNIDADES[m.group(2).lower()]
    numero = formato_numero(m.group(1), unidad)
    if unidad == "cl":
        numero, unidad = formato_numero(str(float(numero.replace(",", ".")) * 10), "ml"), "ml"
    return f"{numero} {unidad}"


def nombre_completo(nombre: str, marca: str, cantidad: str) -> str:
    partes = [nombre]
    if marca and clave(marca) not in clave(nombre):
        partes.append(marca)
    if cantidad and clave(cantidad) not in clave(nombre):
        partes.append(cantidad)
    return " ".join(partes)[:120]


def categoria(tags: list[str], nombre: str) -> str:
    for cat, prefijos in CATEGORIAS_OFF:
        if any(t.startswith(p) for t in tags for p in prefijos):
            return cat
    for cat, patron in CATEGORIAS_NOMBRE:
        if re.search(patron, nombre, re.I):
            return cat
    return "alimentos"  # Open Food Facts es casi todo comida


def leer(origen: Path):
    with origen.open(encoding="utf-8", errors="replace") as f:
        cabecera = f.readline().rstrip("\n").split("\t")
        idx = [cabecera.index(c) for c in COLUMNAS]
        for linea in f:
            # Filtro barato antes de partir la línea: casi todas las 4,5 millones se descartan aquí
            if not (linea.startswith("780") or "en:chile" in linea):
                continue
            campos = linea.rstrip("\n").split("\t")
            if len(campos) < len(cabecera):
                continue
            codigo, nombre, marcas, cantidad, tags, paises = (campos[i] for i in idx)
            codigo = codigo.strip()
            # 999999...: productos de prueba que dejó la gente de Open Food Facts
            if not re.fullmatch(r"\d{8,14}", codigo) or codigo.startswith("999999"):
                continue
            if "en:chile" not in paises and not re.fullmatch(r"780\d{10}", codigo):
                continue
            yield codigo, nombre, marcas, cantidad, tags


def main(origen: Path) -> None:
    filas = {}
    formas_marca: dict[str, Counter] = defaultdict(Counter)
    for codigo, nombre, marcas, cantidad, tags in leer(origen):
        nombre = limpiar_espacios(nombre)
        # Sin letras ("7609111") o de prueba ("Producto Prueba ...") no sirven como sugerencia
        if not re.search(r"[^\W\d_]{2}", nombre) or re.search(r"\b(test|prueba|probando)\b", nombre, re.I):
            continue
        # "Mermelada de mora mermelada de mora"
        palabras = nombre.split()
        mitad = len(palabras) // 2
        if len(palabras) % 2 == 0 and mitad and clave(" ".join(palabras[:mitad])) == clave(" ".join(palabras[mitad:])):
            nombre = " ".join(palabras[:mitad])
        marca = limpiar_espacios(marcas.split(",")[0])
        if marca:
            formas_marca[clave(marca)][marca] += 1
        filas[codigo] = (nombre, marca, cantidad, tags)

    def mejor_marca(marca: str) -> str:
        k = clave(marca)
        if not k:
            return ""
        if k in MARCAS:
            return MARCAS[k]
        # La forma más usada, prefiriendo las que no están todas en mayúsculas o minúsculas
        formas = formas_marca[k].most_common()
        mixtas = [f for f, _ in formas if not f.isupper() and not f.islower()]
        elegida = mixtas[0] if mixtas else formas[0][0]
        return elegida if len(elegida) <= 3 and elegida.isupper() else arreglar_mayusculas(elegida)

    salida = []
    corregidas = Counter()
    for codigo, (nombre, marca, cantidad, tags) in sorted(filas.items()):
        lista_tags = [t for t in tags.split(",") if t]
        marca_buena = mejor_marca(marca)
        if marca and marca_buena != marca:
            corregidas[f"{marca} -> {marca_buena}"] += 1
        nombre = arreglar_mayusculas(nombre)
        cant = normalizar_cantidad(cantidad)
        if not cant and (m := CANTIDAD.search(nombre)) and m.end() >= len(nombre) - 1:
            # "Leche entera 1L": la cantidad venía pegada al final del nombre
            cant = normalizar_cantidad(m.group(0))
            nombre = limpiar_espacios(nombre[: m.start()]) or nombre
        cat = categoria(lista_tags, nombre)
        perecible = (any(t.startswith(PERECIBLES) for t in lista_tags) or bool(PERECIBLES_NOMBRE.search(nombre))) and not NO_PERECIBLES.search(nombre)
        completo = nombre_completo(nombre, marca_buena, cant)
        salida.append("\t".join((codigo, completo, marca_buena, cant, cat, "1" if perecible else "0")))

    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(SALIDA, "wt", encoding="utf-8") as f:
        f.write("codigo\tnombre\tmarca\tcantidad\tcategoria\tperecible\n")
        f.write("\n".join(salida) + "\n")

    print(f"{len(salida)} productos -> {SALIDA} ({SALIDA.stat().st_size // 1024} KB)")
    print("Categorías:", dict(Counter(linea.split("\t")[4] for linea in salida)))
    print(f"Marcas corregidas en {sum(corregidas.values())} productos. Las más comunes:")
    for cambio, n in corregidas.most_common(25):
        print(f"  {n:4}  {cambio}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]).expanduser())
