"""IP real de quien llama, para los límites de peticiones."""
import os

from slowapi.util import get_remote_address
from starlette.requests import Request


def ip_cliente(request: Request) -> str:
    # En Cloud Run, Google añade la IP real AL FINAL de X-Forwarded-For y conserva delante lo que haya escrito el cliente.
    # uvicorn (--proxy-headers) toma la primera, que se puede inventar: así se esquivaba el límite (comprobado el 2026-12-29).
    if os.environ.get("K_SERVICE"):  # variable que solo existe en Cloud Run
        ips = [ip.strip() for v in request.headers.getlist("x-forwarded-for") for ip in v.split(",") if ip.strip()]
        if ips:
            return ips[-1]
    return get_remote_address(request)
