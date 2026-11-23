FROM python:3.12-slim
# ffmpeg pasa los clips a H.264, el único formato que todos los navegadores reproducen
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY camara.py .
ENV PYTHONUNBUFFERED=1
EXPOSE 8080
CMD ["python", "camara.py"]
