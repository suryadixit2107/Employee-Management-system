import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from prometheus_fastapi_instrumentator import Instrumentator
from sqlalchemy import text

from app.config import get_settings
from app.database import SessionLocal
from app.errors import AppError, register_error_handlers
from app.routers import attendance, audit, auth, dashboard, employees, exits, leaves, onboarding
from app.services.exits import close_due_exits

logger = logging.getLogger("ems")


async def exit_job():
    """Every hour, mark employees whose last working day has passed as exited."""
    while True:
        try:
            with SessionLocal() as db:
                closed = close_due_exits(db)
                if closed:
                    logger.info("Closed %s exits", closed)
        except Exception:  # keep the loop alive if the db is briefly down
            logger.exception("exit job failed")
        await asyncio.sleep(3600)


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(exit_job())
    yield
    task.cancel()


app = FastAPI(
    title="Employee Management System API",
    version="1.0.0",
    description="REST API for the EMS take-home assignment. Click **Authorize** and paste an access token from /api/auth/login.",
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

register_error_handlers(app)

for module in (auth, employees, onboarding, attendance, leaves, exits, dashboard, audit):
    app.include_router(module.router)

# Prometheus metrics at /api/metrics (request count, latency, etc.)
Instrumentator(excluded_handlers=["/api/metrics", "/api/health"]).instrument(app).expose(
    app, endpoint="/api/metrics", include_in_schema=False
)


@app.get("/api/health", tags=["health"])
def health():
    """Used by docker healthcheck and monitoring. Also checks the database."""
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except Exception:
        raise AppError(503, "Database is not reachable")
    return {"status": "ok", "database": "ok"}


# ---- cloud deploy only: serve the React build from the API (see Dockerfile.cloud) ----
_static = Path(get_settings().static_dir) if get_settings().static_dir else None
if _static and (_static / "index.html").is_file():
    _static = _static.resolve()

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "same-origin"
        return response

    app.mount("/assets", StaticFiles(directory=_static / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        """Files from the build (favicon, fonts...), otherwise index.html for React Router."""
        if path.startswith("api/"):
            raise AppError(404, "Not found")
        file = (_static / path).resolve()
        if path and file.is_file() and _static in file.parents:
            return FileResponse(file)
        return FileResponse(_static / "index.html")
