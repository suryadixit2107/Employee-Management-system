import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from prometheus_fastapi_instrumentator import Instrumentator
from sqlalchemy import text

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
