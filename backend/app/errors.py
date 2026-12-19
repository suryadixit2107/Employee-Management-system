"""Consistent error responses.

Every error from the API looks like:
    {"error": {"code": "not_found", "message": "Employee not found", "details": null}}
"""
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

STATUS_CODES = {
    400: "bad_request",
    401: "unauthorized",
    403: "forbidden",
    404: "not_found",
    409: "conflict",
    413: "file_too_large",
    415: "unsupported_file_type",
    422: "validation_error",
    423: "account_locked",
}


class AppError(HTTPException):
    """Raise this from any route: raise AppError(404, "Employee not found")."""

    def __init__(self, status_code: int, message: str, details=None):
        super().__init__(status_code=status_code, detail=message)
        self.details = details


def _body(status_code: int, message: str, details=None) -> dict:
    return {
        "error": {
            "code": STATUS_CODES.get(status_code, "error"),
            "message": message,
            "details": details,
        }
    }


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, exc: StarletteHTTPException):
        details = getattr(exc, "details", None)
        return JSONResponse(
            status_code=exc.status_code,
            content=_body(exc.status_code, str(exc.detail), details),
            headers=getattr(exc, "headers", None),
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        # make pydantic errors short and readable for the frontend
        fields = []
        for err in exc.errors():
            location = ".".join(str(p) for p in err["loc"] if p not in ("body", "query", "path"))
            fields.append({"field": location, "message": err["msg"]})
        return JSONResponse(status_code=422, content=_body(422, "Invalid input", fields))
