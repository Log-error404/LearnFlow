from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SQLITE_URL = f"sqlite:///{(BACKEND_ROOT / 'learnflow.db').as_posix()}"


class Settings(BaseSettings):
    app_name: str = "LearnFlow"
    app_env: str = "development"
    secret_key: str = "learnflow-dev-secret-key-change-in-production"
    access_token_expire_minutes: int = 10080

    database_url: str = DEFAULT_SQLITE_URL

    youtube_api_key: str = ""
    ai_api_base_url: str = "https://api.groq.com/openai/v1"
    ai_api_key: str = ""
    ai_model: str = "llama-3.3-70b-versatile"

    sandbox_timeout_seconds: int = 5
    sandbox_memory_limit_mb: int = 128

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
