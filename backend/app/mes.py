"""Utilidades para trabajar con meses en formato "YYYY-MM"."""

import calendar
from datetime import date


def rango_mes(mes: str) -> tuple[date, date]:
    """Primer día del mes y primer día del mes siguiente (exclusivo)."""
    inicio = date(int(mes[:4]), int(mes[5:7]), 1)
    return inicio, date.fromisoformat(sumar_meses(mes, 1) + "-01")


def mes_de(fecha: date) -> str:
    return f"{fecha.year:04d}-{fecha.month:02d}"


def sumar_meses(mes: str, n: int) -> str:
    indice = int(mes[:4]) * 12 + int(mes[5:7]) - 1 + n
    return f"{indice // 12:04d}-{indice % 12 + 1:02d}"


def dias_del_mes(mes: str) -> int:
    return calendar.monthrange(int(mes[:4]), int(mes[5:7]))[1]
