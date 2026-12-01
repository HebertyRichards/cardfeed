import logging
import uuid
from contextvars import ContextVar

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.error_codes import ERRORS, GENERIC_BY_STATUS, ErrorCode

logger = logging.getLogger("cardfeed")

request_id_var: ContextVar[str] = ContextVar("request_id", default="-")


class AppError(Exception):
    def __init__(self, code: ErrorCode) -> None:
        self.code = code


def error_response(code: ErrorCode, message: str | None = None) -> JSONResponse:
    spec = ERRORS[code]
    body = {
        "error": {
            "code": code,
            "type": spec.type,
            "message": message or spec.message,
            "request_id": request_id_var.get(),
        }
    }
    return JSONResponse(status_code=spec.status, content=body)


class RequestIdMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        request_id = uuid.uuid4().hex
        token = request_id_var.set(request_id)

        async def send_with_id(message: Message) -> None:
            if message["type"] == "http.response.start":
                message.setdefault("headers", []).append((b"x-request-id", request_id.encode()))
            await send(message)

        try:
            await self.app(scope, receive, send_with_id)
        finally:
            request_id_var.reset(token)


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error(_: Request, exc: AppError) -> JSONResponse:
        return error_response(exc.code)

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        return error_response(GENERIC_BY_STATUS.get(exc.status_code, ErrorCode.BAD_REQUEST))

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        # Field paths only; never echo the submitted values.
        fields = sorted({".".join(str(p) for p in e["loc"]) for e in exc.errors()})
        return error_response(ErrorCode.VALIDATION_ERROR, "Invalid fields: " + ", ".join(fields))

    @app.exception_handler(Exception)
    async def unhandled(_: Request, exc: Exception) -> JSONResponse:
        logger.exception("unhandled error request_id=%s", request_id_var.get(), exc_info=exc)
        return error_response(ErrorCode.INTERNAL_ERROR)
