from fastapi import FastAPI

app = FastAPI(
    title="Employee Management System API",
    version="1.0.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)


@app.get("/api/health", tags=["health"])
def health():
    return {"status": "ok"}
