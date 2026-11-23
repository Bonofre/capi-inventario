from app import catalogo
from app.db import get_db
from app.main import app


def cargar_catalogo() -> int:
    db = next(app.dependency_overrides[get_db]())
    return catalogo.cargar(db)


def test_sugiere_datos_de_un_codigo_nuevo(cliente, admin):
    assert cargar_catalogo() > 9000

    r = cliente.get("/api/productos/catalogo/7702103978134")
    assert r.status_code == 200
    assert r.json() == {
        "codigo": "7702103978134",
        "nombre": "Zucaritas Kellogg's 450 g",
        "marca": "Kellogg's",
        "cantidad": "450 g",
        "categoria": "alimentos",
        "perecible": False,
    }
    assert cliente.get("/api/productos/catalogo/0000000000001").status_code == 404


def test_encuentra_el_codigo_con_o_sin_ceros_adelante(cliente, admin):
    cargar_catalogo()
    # En el catálogo está como EAN-13 con un 0 adelante; el lector lo puede entregar como UPC-A de 12
    assert cliente.get("/api/productos/catalogo/040000536819").json()["codigo"] == "0040000536819"


def test_volver_a_cargar_no_duplica_y_pide_sesion(cliente, admin):
    assert cargar_catalogo() == cargar_catalogo()
    del cliente.headers["Authorization"]
    assert cliente.get("/api/productos/catalogo/7702103978134").status_code == 401
