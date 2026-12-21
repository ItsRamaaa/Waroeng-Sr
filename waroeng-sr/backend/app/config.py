from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    mongo_url: str = "mongodb://127.0.0.1:27017"
    db_name: str = "waroeng_sr"
    jwt_secret: str = "dev-only-change-me"
    cors_origins: str = "http://localhost:3000"
    upload_dir: str = "uploads"
    cookie_secure: bool = False  # set True once the site runs on HTTPS
    token_hours: int = 12
    seed_owner_password: str = ""
    seed_admin_password: str = ""
    seed_kasir_password: str = ""
    seed_dapur_password: str = ""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
