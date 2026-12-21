from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """All settings come from environment variables (see .env.example).

    Defaults here are only for local development / tests.
    """

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./ems.db"

    jwt_secret: str = "dev-secret-change-me"
    access_token_minutes: int = 15
    refresh_token_days: int = 7
    cookie_secure: bool = False  # set true when served over https

    max_failed_logins: int = 5
    lockout_minutes: int = 15

    # forgot password: a signed, one-time link that expires after this many minutes
    password_reset_minutes: int = 30
    # the link is emailed; for an easy demo it is also shown on screen. False = email only.
    password_reset_show_link: bool = True
    app_base_url: str = "http://employee.stpl"

    # email: in docker this is mailpit (a local mail catcher). Empty host = emails are not sent.
    smtp_host: str = ""
    smtp_port: int = 1025
    mail_from: str = "OJI People Portal <no-reply@employee.stpl>"

    # leave quotas per calendar year (working days)
    leave_casual_days: int = 12
    leave_sick_days: int = 10
    leave_earned_days: int = 15

    app_timezone: str = "Asia/Kolkata"
    half_day_hours: float = 4.0
    office_start_time: str = "09:30"  # check-in after this time counts as late

    upload_dir: str = "./uploads"
    max_upload_mb: int = 5

    seed_password: str = "Password@123"

    # cloud deploy only (Dockerfile.cloud): folder with the built React app. The API then serves
    # the website too, so one container is enough. Empty = off (docker compose uses nginx instead).
    static_dir: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
