"""Cámara de seguridad de Capi Hogar (antes jarvis).

Lee la cámara USB, detecta movimiento, graba un clip mientras dura y lo deja como
evento en la base de Capi. Además:
- expone /estado, /foto y /stream solo dentro de la red de Docker (la API de Capi
  les pone el login encima);
- borra las grabaciones más viejas que RETENCION_DIAS;
- crea el evento de cualquier grabación que haya quedado sin registrar
  (si la base estaba caída, o las que venían de jarvis).
"""

import json
import os
import re
import shutil
import subprocess
import threading
import time
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import cv2
import psycopg

VIDEO_DEVICE = os.getenv("VIDEO_DEVICE", "/dev/video0")
GRABACIONES = Path(os.getenv("GRABACIONES_DIR", "/grabaciones"))
DATABASE_URL = os.environ["DATABASE_URL"]
RETENCION_DIAS = int(os.getenv("RETENCION_DIAS", 30))  # 0 = no borrar nunca
UMBRAL_MOVIMIENTO = int(os.getenv("UMBRAL_MOVIMIENTO", 500))  # área mínima (px) que debe cambiar
FPS_GRABACION = int(os.getenv("FPS_GRABACION", 15))
SEGUNDOS_SIN_MOVIMIENTO = int(os.getenv("SEGUNDOS_SIN_MOVIMIENTO", 8))  # antes de cortar el clip
SEGUNDOS_MAX_CLIP = int(os.getenv("SEGUNDOS_MAX_CLIP", 300))
PUERTO = int(os.getenv("PUERTO", 8080))
FPS_VIVO = 12  # basta para mirar y no satura el túnel

NOMBRE = re.compile(r"^(\d{8}_\d{6})\.mp4$")
CRUDO = re.compile(r"^\.(\d{8}_\d{6})\.raw\.mp4$")
FFMPEG = shutil.which("ffmpeg")

_lock = threading.Lock()
_hay_foto = threading.Condition(_lock)
_estado = {"camara": False, "movimiento": False, "grabando": False}
_ultimo_jpeg: bytes | None = None
_hora_jpeg = 0.0
_ultimo_pedido = 0.0  # cuándo alguien pidió imagen; si nadie mira, no se codifica JPEG


def log(*partes):
    print(datetime.now().strftime("%Y-%m-%d %H:%M:%S"), *partes, flush=True)


def momento_de(marca: str) -> datetime:
    return datetime.strptime(marca, "%Y%m%d_%H%M%S").replace(tzinfo=timezone.utc)


# --- Base de datos ---

def guardar_evento(archivo: str, confianza: float | None) -> bool:
    marca = NOMBRE.match(archivo).group(1)
    try:
        with psycopg.connect(DATABASE_URL, connect_timeout=5) as conexion:
            conexion.execute(
                "INSERT INTO eventos_seguridad (momento, tipo, confianza, archivo) VALUES (%s, 'movimiento', %s, %s)"
                " ON CONFLICT (archivo) DO NOTHING",
                (momento_de(marca), confianza, archivo),
            )
        return True
    except psycopg.Error as error:
        # La grabación queda en el disco; el mantenimiento la registra cuando la base vuelva
        log("No se pudo guardar el evento:", error)
        return False


# --- Captura y grabación ---

def terminar_clip(crudo: Path, final: Path, confianza: float | None, rescate: bool = False):
    """OpenCV solo escribe MPEG-4 Part 2, que los navegadores no reproducen: se pasa a H.264.

    En un rescate (clip que quedó a medias por un corte) un archivo que ffmpeg no puede leer
    está corrupto y se descarta.
    """
    listo = False
    if FFMPEG:
        try:
            resultado = subprocess.run(
                [FFMPEG, "-y", "-loglevel", "error", "-i", str(crudo), "-c:v", "libx264", "-preset", "veryfast",
                 "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(final)],
                capture_output=True, timeout=600,
            )
            listo = resultado.returncode == 0 and final.is_file()
            if not listo:
                log("Error transcodificando:", resultado.stderr.decode(errors="ignore")[-500:])
        except Exception as error:  # noqa: BLE001 - nunca perder el clip por un error de ffmpeg
            log("Error transcodificando:", error)
    if listo:
        crudo.unlink(missing_ok=True)
    elif rescate and FFMPEG:
        log("Clip a medias irrecuperable, se descarta:", crudo.name)
        crudo.unlink(missing_ok=True)
        return
    else:
        # Mejor un archivo que el navegador no reproduce que perder la grabación
        try:
            crudo.replace(final)
        except OSError:
            return
    guardar_evento(final.name, confianza)


def abrir_camara():
    camara = cv2.VideoCapture(VIDEO_DEVICE)
    camara.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
    camara.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
    camara.set(cv2.CAP_PROP_FPS, 30)
    return camara


def capturar():
    global _ultimo_jpeg, _hora_jpeg
    camara = None
    anterior = None
    escritor = None
    crudo = final = None
    inicio_clip = ultimo_movimiento = 0.0
    confianza_max = 0.0
    avisado = False

    while True:
        if camara is None or not camara.isOpened():
            camara = abrir_camara()
        ok, cuadro = camara.read() if camara.isOpened() else (False, None)
        with _lock:
            _estado["camara"] = bool(ok)
        if not ok:
            if not avisado:
                log(f"Sin imagen de {VIDEO_DEVICE}; reintentando")
                avisado = True
            camara.release()
            camara = None
            time.sleep(2)
            continue
        if avisado:
            log("Cámara conectada")
            avisado = False

        gris = cv2.GaussianBlur(cv2.cvtColor(cuadro, cv2.COLOR_BGR2GRAY), (21, 21), 0)
        hay_movimiento = False
        confianza = 0.0
        if anterior is not None:
            diferencia = cv2.threshold(cv2.absdiff(anterior, gris), 25, 255, cv2.THRESH_BINARY)[1]
            diferencia = cv2.dilate(diferencia, None, iterations=2)
            contornos, _ = cv2.findContours(diferencia, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            mayor = max((cv2.contourArea(c) for c in contornos), default=0)
            if mayor >= UMBRAL_MOVIMIENTO:
                hay_movimiento = True
                confianza = min(mayor / (cuadro.shape[0] * cuadro.shape[1]), 1.0)
        anterior = gris

        ahora = time.monotonic()
        if hay_movimiento:
            ultimo_movimiento = ahora
            confianza_max = max(confianza_max, confianza)
            if escritor is None:
                marca = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
                final = GRABACIONES / f"{marca}.mp4"
                crudo = GRABACIONES / f".{marca}.raw.mp4"
                escritor = cv2.VideoWriter(str(crudo), cv2.VideoWriter_fourcc(*"mp4v"), FPS_GRABACION,
                                           (cuadro.shape[1], cuadro.shape[0]))
                inicio_clip = ahora
                confianza_max = confianza

        if escritor is not None:
            escritor.write(cuadro)
            if ahora - ultimo_movimiento >= SEGUNDOS_SIN_MOVIMIENTO or ahora - inicio_clip >= SEGUNDOS_MAX_CLIP:
                escritor.release()
                threading.Thread(target=terminar_clip, args=(crudo, final, round(confianza_max, 3)), daemon=True).start()
                escritor = None

        jpeg = None
        if ahora - _ultimo_pedido < 5:
            ok_jpeg, buffer = cv2.imencode(".jpg", cuadro, [cv2.IMWRITE_JPEG_QUALITY, 80])
            jpeg = buffer.tobytes() if ok_jpeg else None
        with _lock:
            _estado["movimiento"] = hay_movimiento
            _estado["grabando"] = escritor is not None
            if jpeg:
                _ultimo_jpeg = jpeg
                _hora_jpeg = ahora
                _hay_foto.notify_all()


# --- Mantenimiento: retención y eventos faltantes ---

def mantener():
    ahora = datetime.now(timezone.utc)
    limite = ahora - timedelta(days=RETENCION_DIAS) if RETENCION_DIAS > 0 else None
    borrados = 0
    en_disco = set()

    for archivo in list(GRABACIONES.iterdir()):
        if m := NOMBRE.match(archivo.name):
            if limite and momento_de(m.group(1)) < limite:
                archivo.unlink(missing_ok=True)
                borrados += 1
            else:
                en_disco.add(archivo.name)
        elif (m := CRUDO.match(archivo.name)) and ahora - momento_de(m.group(1)) > timedelta(hours=1):
            # Quedó a medias (se cortó la luz o se reinició el contenedor): se rescata
            terminar_clip(archivo, GRABACIONES / f"{m.group(1)}.mp4", None, rescate=True)

    with psycopg.connect(DATABASE_URL, connect_timeout=5) as conexion:
        if limite:
            conexion.execute("DELETE FROM eventos_seguridad WHERE momento < %s", (limite,))
        registrados = {fila[0] for fila in conexion.execute("SELECT archivo FROM eventos_seguridad WHERE archivo IS NOT NULL")}
        faltan = sorted(en_disco - registrados)
        with conexion.cursor() as cursor:
            cursor.executemany(
                "INSERT INTO eventos_seguridad (momento, tipo, confianza, archivo) VALUES (%s, 'movimiento', NULL, %s)"
                " ON CONFLICT (archivo) DO NOTHING",
                [(momento_de(NOMBRE.match(a).group(1)), a) for a in faltan],
            )
    if borrados or faltan:
        log(f"Mantenimiento: {borrados} grabaciones borradas por antigüedad, {len(faltan)} eventos recuperados")


def mantenimiento():
    time.sleep(20)  # que la API alcance a crear las tablas
    while True:
        try:
            mantener()
            espera = 3600
        except Exception as error:  # noqa: BLE001 - se reintenta solo
            log("Mantenimiento falló, se reintenta en 1 minuto:", error)
            espera = 60
        time.sleep(espera)


# --- HTTP interno ---

def esperar_foto(ultima: bytes | None = None) -> bytes | None:
    global _ultimo_pedido
    with _hay_foto:
        _ultimo_pedido = time.monotonic()
        # Si nadie estaba mirando, la última imagen es vieja: se espera una nueva
        if _ultimo_jpeg is None or _ultimo_jpeg is ultima or _ultimo_pedido - _hora_jpeg > 1:
            _hay_foto.wait(timeout=2)
        return _ultimo_jpeg


class Manejador(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def responder(self, codigo: int, cuerpo: bytes, tipo: str):
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(cuerpo)

    def do_GET(self):
        if self.path == "/estado":
            with _lock:
                cuerpo = json.dumps(_estado).encode()
            self.responder(200, cuerpo, "application/json")
        elif self.path == "/foto":
            if foto := esperar_foto():
                self.responder(200, foto, "image/jpeg")
            else:
                self.responder(503, b"sin imagen", "text/plain")
        elif self.path == "/stream":
            self.send_response(200)
            self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=frame")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            enviada = None
            try:
                while True:
                    foto = esperar_foto(enviada)
                    if foto and foto is not enviada:
                        enviada = foto
                        self.wfile.write(b"--frame\r\nContent-Type: image/jpeg\r\nContent-Length: "
                                         + str(len(foto)).encode() + b"\r\n\r\n" + foto + b"\r\n")
                        self.wfile.flush()
                    time.sleep(1 / FPS_VIVO)
            except (BrokenPipeError, ConnectionResetError):
                pass
        else:
            self.responder(404, b"no existe", "text/plain")


if __name__ == "__main__":
    GRABACIONES.mkdir(parents=True, exist_ok=True)
    if not FFMPEG:
        log("Aviso: no hay ffmpeg; las grabaciones no se podrán ver en el navegador")
    log(f"Cámara {VIDEO_DEVICE}, grabaciones en {GRABACIONES},",
        f"se guardan {RETENCION_DIAS} días" if RETENCION_DIAS else "no se borran nunca")
    threading.Thread(target=capturar, daemon=True).start()
    threading.Thread(target=mantenimiento, daemon=True).start()
    servidor = ThreadingHTTPServer(("0.0.0.0", PUERTO), Manejador)
    servidor.daemon_threads = True
    servidor.serve_forever()
