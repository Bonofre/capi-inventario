from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://capi:capi@localhost:5432/capi"
    secret_key: str = "cambia-esta-clave-en-el-env"
    web_dir: str | None = None  # carpeta con la web compilada (frontend/dist)
    token_minutos: int = 60 * 24 * 30  # 30 días: es una app familiar, no un banco
    # Seguridad: el servicio de la cámara y la carpeta donde deja las grabaciones
    camara_url: str = "http://camara:8080"
    grabaciones_dir: str = "/grabaciones"
    # En el .env va como JSON: CORS_ORIGINS=["http://localhost:5173"]
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://localhost",
        "capacitor://localhost",
    ]


settings = Settings()
