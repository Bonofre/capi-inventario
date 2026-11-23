from datetime import date, timedelta

from app.mes import mes_de, sumar_meses

HOY = date.today()


def hace(dias: int) -> str:
    return (HOY - timedelta(days=dias)).isoformat()


def en(dias: int) -> str:
    return (HOY + timedelta(days=dias)).isoformat()


def crear_producto(cliente, **datos) -> int:
    r = cliente.post("/api/productos", json=datos)
    assert r.status_code == 201, r.text
    return r.json()["id"]


def test_solo_admin_agrega_familia(cliente, admin):
    assert admin["rol"] == "admin"
    nuevo = {"nombre": "Hijo", "email": "hijo@casa.cl", "password": "secreto2"}
    assert cliente.post("/api/auth/registro", json=nuevo).json()["rol"] == "miembro"

    del cliente.headers["Authorization"]
    otro = {"nombre": "Extraño", "email": "x@x.cl", "password": "secreto3"}
    assert cliente.post("/api/auth/registro", json=otro).status_code == 403
    assert cliente.get("/api/productos").status_code == 401


def test_flujo_completo(cliente, admin):
    leche = crear_producto(cliente, nombre="Leche", categoria="alimentos", perecible=True, stock_minimo=2, codigo_barra="780001")
    yogur = crear_producto(cliente, nombre="Yogur", categoria="alimentos", perecible=True)
    shampoo = crear_producto(cliente, nombre="Shampoo", categoria="aseo")
    pan = crear_producto(cliente, nombre="Pan", categoria="alimentos", unidad="kg")

    r = cliente.post("/api/compras", json={"fecha": hace(60), "tienda": "Líder", "items": [
        {"producto_id": leche, "cantidad": 12, "precio_unitario": 1000, "fecha_vencimiento": en(60)},
        {"producto_id": yogur, "cantidad": 6, "precio_unitario": 500, "fecha_vencimiento": en(3)},
        {"producto_id": shampoo, "cantidad": 2, "precio_unitario": 3000},
    ]})
    assert r.status_code == 201, r.text
    assert r.json()["total"] == 12 * 1000 + 6 * 500 + 2 * 3000

    r = cliente.post("/api/compras", json={"fecha": HOY.isoformat(), "items": [
        {"producto_id": pan, "cantidad": 1.5, "precio_unitario": 2000, "fecha_vencimiento": en(2)},
    ]})
    assert r.status_code == 201

    # consumos: la leche se usa, el yogur se pierde en parte
    assert cliente.post("/api/consumos", json={"producto_id": leche, "cantidad": 10, "fecha": hace(5)}).status_code == 201
    r = cliente.post("/api/consumos", json={"producto_id": yogur, "cantidad": 2, "motivo": "vencido", "fecha": hace(1)})
    assert r.json()["costo"] == 1000
    cliente.post("/api/consumos", json={"producto_id": yogur, "cantidad": 1, "fecha": hace(1)})
    assert cliente.post("/api/consumos", json={"producto_id": leche, "cantidad": 50}).status_code == 400

    assert cliente.get("/api/productos/codigo/780001").json()["stock"] == 2

    mes = mes_de(HOY)
    cliente.post("/api/servicios", json={"tipo": "luz", "periodo": mes, "monto": 30000})
    cliente.post("/api/servicios", json={"tipo": "luz", "periodo": sumar_meses(mes, -1), "monto": 34000, "pagado": True})

    resumen = cliente.get("/api/analisis/resumen").json()
    assert resumen["total_compras"] == 3000
    assert resumen["total_servicios"] == 30000
    assert len(resumen["servicios_pendientes"]) == 1

    vencen = cliente.get("/api/analisis/por-vencer", params={"dias": 7}).json()
    assert {v["producto"] for v in vencen} == {"Yogur", "Pan"}

    duracion = {d["producto"]: d for d in cliente.get("/api/analisis/duracion").json()}
    assert duracion["Leche"]["consumo_diario"] > 0
    assert duracion["Leche"]["dias_restantes"] is not None
    assert duracion["Shampoo"]["dias_restantes"] is None

    pred = cliente.get("/api/analisis/prediccion").json()
    comprar = {c["producto"]: c for c in pred["comprar"]}
    no_comprar = {n["producto"]: n["motivo"] for n in pred["no_comprar"]}
    assert comprar["Leche"]["cantidad_sugerida"] > 0
    assert comprar["Leche"]["costo_estimado"] == comprar["Leche"]["cantidad_sugerida"] * 1000
    assert "No se ha usado" in no_comprar["Shampoo"]
    assert "venció o botó" in (comprar.get("Yogur", {}).get("nota") or no_comprar.get("Yogur", ""))
    assert pred["servicios_estimados"] == [{"clave": "luz", "monto": 32000}]

    r = cliente.post("/api/recetas", json={"nombre": "Batido", "ingredientes": [
        {"producto_id": leche, "cantidad": 1}, {"producto_id": yogur, "cantidad": 1},
    ]})
    assert r.status_code == 201, r.text
    cliente.post("/api/recetas", json={"nombre": "Leche asada", "ingredientes": [{"producto_id": leche, "cantidad": 5}]})

    recetas = cliente.get("/api/analisis/recetas").json()
    assert recetas[0]["nombre"] == "Batido"
    assert recetas[0]["se_puede_preparar"] and recetas[0]["usa_por_vencer"] == ["Yogur"]
    assert recetas[1]["faltantes"] == ["Leche"]

    historial = cliente.get("/api/analisis/historial", params={"meses": 3}).json()
    assert [h["mes"] for h in historial] == [sumar_meses(mes, -2), sumar_meses(mes, -1), mes]


def test_consumo_sale_primero_lo_que_vence_antes(cliente, admin):
    arroz = crear_producto(cliente, nombre="Arroz", categoria="alimentos")
    cliente.post("/api/compras", json={"fecha": hace(10), "items": [
        {"producto_id": arroz, "cantidad": 2, "precio_unitario": 1000, "fecha_vencimiento": en(100)},
        {"producto_id": arroz, "cantidad": 2, "precio_unitario": 1500, "fecha_vencimiento": en(20)},
    ]})
    r = cliente.post("/api/consumos", json={"producto_id": arroz, "cantidad": 3})
    assert r.json()["costo"] == 2 * 1500 + 1 * 1000
