from fastapi.testclient import TestClient


def test_read_root(client: TestClient):
    response = client.get("/")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "message": "CDD Pro API is running"}


def test_docs_cerrados_por_defecto(client: TestClient):
    for ruta in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(ruta).status_code == 404


def test_admin_backup_sin_token_no_existe(client: TestClient, monkeypatch):
    monkeypatch.delenv("CDD_ADMIN_TOKEN", raising=False)
    assert client.post("/admin/backup").status_code == 404


def test_admin_backup_exige_token(client: TestClient, monkeypatch):
    monkeypatch.setenv("CDD_ADMIN_TOKEN", "token-de-prueba")
    assert client.post("/admin/backup").status_code == 403
    assert client.post("/admin/backup", headers={"X-Admin-Token": "otro"}).status_code == 403
    assert client.post("/admin/backup", headers={"X-Admin-Token": "token-de-prueba"}).status_code in (200, 500)


def test_cors_permite_la_app_de_escritorio_y_la_web(client: TestClient):
    for origen in ("http://tauri.localhost", "https://cuadernofp.web.app"):
        r = client.get("/", headers={"Origin": origen})
        assert r.headers.get("access-control-allow-origin") == origen
    assert "access-control-allow-origin" not in client.get("/", headers={"Origin": "https://otra-web.example"}).headers


def test_no_queda_ninguna_ruta_de_ia(client: TestClient):
    for ruta in ("/api/ai/chat", "/api/ai/generar-texto", "/api/ai/parse-curriculum"):
        assert client.post(ruta, json={"prompt": "hola"}).status_code == 404


def _peticion(xff: str | None):
    from starlette.requests import Request
    cabeceras = [(b"x-forwarded-for", xff.encode())] if xff else []
    return Request({"type": "http", "method": "GET", "path": "/", "headers": cabeceras, "client": ("10.0.0.1", 1)})


def test_el_limite_usa_la_ip_que_pone_google_y_no_la_inventada(monkeypatch):
    from utils.ip_cliente import ip_cliente
    monkeypatch.setenv("K_SERVICE", "cdd-backend")
    assert ip_cliente(_peticion("1.2.3.4, 203.0.113.9")) == "203.0.113.9"
    assert ip_cliente(_peticion("203.0.113.9")) == "203.0.113.9"
    assert ip_cliente(_peticion(None)) == "10.0.0.1"


def test_fuera_de_cloud_run_no_se_fia_de_la_cabecera(monkeypatch):
    from utils.ip_cliente import ip_cliente
    monkeypatch.delenv("K_SERVICE", raising=False)
    assert ip_cliente(_peticion("1.2.3.4")) == "10.0.0.1"
