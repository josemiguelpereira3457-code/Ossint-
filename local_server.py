from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import unquote
from datetime import datetime, timezone
import json
import os
import threading
import time
import uuid

ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"
PORT = 8765

API_TOKEN = os.environ.get("PRIVACY_API_TOKEN", "").strip()
JOBS = {}
JOBS_LOCK = threading.Lock()
MAX_BODY = 64 * 1024

FILES = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "application/javascript; charset=utf-8"),
    "/manifest.webmanifest": ("manifest.webmanifest", "application/manifest+json"),
    "/sw.js": ("sw.js", "application/javascript; charset=utf-8"),
    "/icon.svg": ("icon.svg", "image/svg+xml"),
    "/icon-192.png": ("icon-192.png", "image/png"),
    "/icon-512.png": ("icon-512.png", "image/png"),
    "/icon-maskable-512.png": ("icon-maskable-512.png", "image/png"),
}


def now():
    return datetime.now(timezone.utc).isoformat()


def run_engine(job_type, target, context):
    """
    Aquí se conectan los motores reales de Termux.

    Por ahora devuelve datos de demostración para probar
    toda la comunicación entre la PWA y la API.
    """
    time.sleep(1.5)

    return {
        "summary": (
            f"Trabajo de demostración para {target}. "
            "Todavía no hay un motor real conectado."
        ),
        "details": [
            {
                "module": "demo",
                "type": job_type,
                "target": target,
                "context": context
            }
        ],
        "evidence": [],
        "conclusions": [
            "Conecta los motores de Termux dentro de run_engine() "
            "para obtener resultados reales."
        ]
    }


def run_job(job_id):
    with JOBS_LOCK:
        job = JOBS.get(job_id)

        if not job:
            return

        job["status"] = "running"
        job["started_at"] = now()

    try:
        results = run_engine(
            job["type"],
            job["target"],
            job["context"]
        )

        with JOBS_LOCK:
            job["status"] = "completed"
            job["finished_at"] = now()
            job["results"] = results
    except Exception as exc:
        with JOBS_LOCK:
            job["status"] = "failed"
            job["finished_at"] = now()
            job["error"] = str(exc)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def send_data(self, status, data, content_type):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def send_json(self, status, payload):
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_data(
            status,
            data,
            "application/json; charset=utf-8"
        )

    def authorized(self):
        if not API_TOKEN:
            return True

        header = self.headers.get("Authorization", "")
        return header == f"Bearer {API_TOKEN}"

    def do_GET(self):
        path = unquote(self.path.split("?", 1)[0])

        if path == "/api/health":
            return self.send_json(200, {
                "status": "online",
                "service": "Privacy OSINT Local",
                "version": "0.3"
            })

        if path.startswith("/api/jobs/"):
            if not self.authorized():
                return self.send_json(401, {
                    "error": "No autorizado"
                })

            job_id = path.rsplit("/", 1)[-1]

            with JOBS_LOCK:
                job = JOBS.get(job_id)

            if not job:
                return self.send_json(404, {
                    "error": "Trabajo no encontrado"
                })

            return self.send_json(200, job)

        if path not in FILES:
            return self.send_data(
                404,
                b"Not found",
                "text/plain; charset=utf-8"
            )

        filename, content_type = FILES[path]

        try:
            data = (ROOT / filename).read_bytes()
            self.send_data(200, data, content_type)
        except OSError:
            self.send_data(
                500,
                b"File unavailable",
                "text/plain; charset=utf-8"
            )

    def do_POST(self):
        path = unquote(self.path.split("?", 1)[0])

        if path != "/api/scans":
            return self.send_json(404, {
                "error": "Ruta no encontrada"
            })

        if not self.authorized():
            return self.send_json(401, {
                "error": "No autorizado"
            })

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0

        if length <= 0 or length > MAX_BODY:
            return self.send_json(400, {
                "error": "Cuerpo inválido"
            })

        try:
            raw = self.rfile.read(length)
            data = json.loads(raw.decode("utf-8"))
        except Exception:
            return self.send_json(400, {
                "error": "JSON inválido"
            })

        job_type = str(data.get("type", "")).strip().upper()
        target = str(data.get("target", "")).strip()
        context = str(data.get("context", "")).strip()
        authorized = data.get("authorized") is True

        if job_type not in ("USER", "INFRA"):
            return self.send_json(400, {
                "error": "Tipo de análisis inválido"
            })

        if not target:
            return self.send_json(400, {
                "error": "Falta el objetivo"
            })

        if not context:
            return self.send_json(400, {
                "error": "Falta el contexto o la autorización"
            })

        if not authorized:
            return self.send_json(400, {
                "error": "Debes confirmar que tienes autorización"
            })

        job_id = uuid.uuid4().hex

        job = {
            "job_id": job_id,
            "status": "queued",
            "type": job_type,
            "target": target,
            "context": context,
            "created_at": now(),
            "started_at": None,
            "finished_at": None,
            "results": None,
            "error": None
        }

        with JOBS_LOCK:
            JOBS[job_id] = job

        threading.Thread(
            target=run_job,
            args=(job_id,),
            daemon=True
        ).start()

        return self.send_json(202, {
            "job_id": job_id,
            "status": "queued"
        })

    def log_message(self, fmt, *args):
        print("[Privacy OSINT]", fmt % args)


if __name__ == "__main__":
    if not API_TOKEN:
        print("AVISO: PRIVACY_API_TOKEN está vacío.")
        print("No expongas este servidor a internet sin poner un token.")

    print(f"Privacy OSINT disponible en http://{HOST}:{PORT}")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
