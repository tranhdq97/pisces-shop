from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Application
    APP_NAME: str = "Pisces F&B Management"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False
    # Business day boundaries (reports, order filters, SOP checklists). IANA name.
    SHOP_TIMEZONE: str = "Asia/Ho_Chi_Minh"

    # Database
    DATABASE_URL: str

    # Security
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 240  # 4 hours — staff tablets/phones stay signed in

    # Public landing media uploads (superadmin). Whole number of mebibytes (MiB).
    ABOUT_UPLOAD_MAX_MIB: int = 250

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
    )


settings = Settings()
