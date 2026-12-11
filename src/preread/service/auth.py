"""Optional HTTP Basic Auth for the judges' demo. Off unless JUDGE_PASS is set."""
from __future__ import annotations

import base64
import hmac
import os

from starlette.responses import Response
from starlette.types import ASGIApp, Receive, Scope, Send

OPEN_PATHS = frozenset({"/api/health"})


class JudgeAuth:
    def __init__(self, app: ASGIApp, user: str, password: str) -> None:
        self.app = app
        self._expected = f"{user}:{password}".encode()

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["path"] in OPEN_PATHS:
            await self.app(scope, receive, send)
            return
        header = dict(scope["headers"]).get(b"authorization", b"").decode()
        ok = False
        if header.lower().startswith("basic "):
            try:
                ok = hmac.compare_digest(base64.b64decode(header[6:]), self._expected)
            except ValueError:
                ok = False
        if ok:
            await self.app(scope, receive, send)
            return
        resp = Response("Authentication required", 401, {"WWW-Authenticate": 'Basic realm="PreRead judges"'})
        await resp(scope, receive, send)


def install(app) -> None:
    password = os.environ.get("JUDGE_PASS")
    if password:
        app.add_middleware(JudgeAuth, user=os.environ.get("JUDGE_USER", "judge"), password=password)
