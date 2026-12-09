"""Bound request bodies before parsing, with narrowly scoped editorial limits."""

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send


class BodyLimitMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["method"] not in {"POST", "PUT", "PATCH", "DELETE"}:
            await self.app(scope, receive, send)
            return
        path = scope["path"]
        limit = 32 * 1024
        if path.startswith(("/v1/admin/editorial/", "/v1/admin/newsletter/", "/v1/admin/careers/")):
            limit = 512 * 1024
            if path == "/v1/admin/editorial/media" and scope["method"] == "POST":
                limit = 5 * 1024 * 1024 + 16 * 1024
        elif path == "/v1/newsletter/events":
            limit = 64 * 1024
        elif path == "/v1/careers/applications":
            limit = 5 * 1024 * 1024 + 64 * 1024
        headers = dict(scope["headers"])

        async def refuse(status: int, code: str) -> None:
            response = JSONResponse({"code": code, "fields": []}, status_code=status)
            await response(scope, receive, send)

        length = headers.get(b"content-length")
        if length is None and scope["method"] in {"POST", "PUT", "PATCH"}:
            await refuse(411, "length_required")
            return
        try:
            declared = int(length) if length is not None else 0
            if declared < 0:
                raise ValueError
        except ValueError:
            await refuse(400, "bad_request")
            return
        if declared > limit:
            await refuse(413, "content_too_large")
            return
        chunks = []
        size = 0
        while True:
            event = await receive()
            if event["type"] == "http.disconnect":
                return
            chunk = event.get("body", b"")
            size += len(chunk)
            if size > limit:
                await refuse(413, "content_too_large")
                return
            chunks.append(chunk)
            if not event.get("more_body", False):
                break
        delivered = False

        async def replay() -> dict:
            nonlocal delivered
            if delivered:
                return await receive()
            delivered = True
            return {"type": "http.request", "body": b"".join(chunks), "more_body": False}

        await self.app(scope, replay, send)
