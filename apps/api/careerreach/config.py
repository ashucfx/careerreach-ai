from functools import lru_cache

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="CAREERREACH_", env_file=".env", env_ignore_empty=True, extra="ignore"
    )

    environment: str = "development"
    frontend_origin: str = "http://localhost:3000"
    model_base_url: str = "https://api.openai.com/v1"
    model_api_key: SecretStr | None = None
    reasoning_model: str = "gpt-4.1"
    communication_model: str = "gpt-4.1-mini"
    extraction_model: str = "gpt-4.1-mini"
    model_fallback: str | None = None
    brave_search_api_key: SecretStr | None = None
    google_oauth_client_id: str | None = None
    google_oauth_client_secret: SecretStr | None = None
    google_oauth_redirect_uri: str | None = None
    email_token_encryption_key: SecretStr | None = None
    model_timeout_seconds: float = 30.0
    model_max_retries: int = 2
    database_url: str | None = None
    migration_database_url: str | None = None
    runtime_database_user: str | None = None
    runtime_database_password: SecretStr | None = None
    auth_signing_key: SecretStr | None = None
    auth_token_ttl_minutes: int = Field(default=15, gt=0, le=1440)
    auth_issuer: str = "careerreach-api"
    auth_audience: str = "careerreach-user"
    temporal_address: str = "localhost:7233"
    temporal_namespace: str = "default"
    temporal_task_queue: str = "careerreach-workflows"
    razorpay_key_id: str | None = None
    razorpay_key_secret: SecretStr | None = None
    razorpay_webhook_secret: SecretStr | None = None
    razorpay_monthly_plan_id: str | None = None
    razorpay_annual_plan_id: str | None = None
    razorpay_monthly_amount_paise: int = Field(default=99_900, gt=0)
    razorpay_annual_amount_paise: int = Field(default=999_900, gt=0)
    billing_free_discoveries_per_month: int = Field(default=10, gt=0)
    billing_pro_discoveries_per_month: int = Field(default=100, gt=0)
    billing_free_drafts_per_month: int = Field(default=3, gt=0)
    billing_pro_drafts_per_month: int = Field(default=50, gt=0)


@lru_cache
def get_settings() -> Settings:
    return Settings()
