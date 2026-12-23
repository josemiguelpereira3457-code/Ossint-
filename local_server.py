from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import unquote
import json

ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"
PORT = 8765

FILES = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "application/javascript; charset=utf-8"),
    "/manifest.webmanifest": ("manifest.webmanifest", "application/manifest+json"),
    "/sw.js": ("sw.js", "application/javascript; charset=utf-8"),
    "/icon.svg": ("icon.svg", "image/svg+xml"),
}

class Handler(BaseHTTPRequestHandler):
    def send_data(self, status, data, content_type):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = unquote(self.path.split("?", 1)[0])

        if path == "/api/health":
            data = json.dumps({
                "status": "online",
                "service": "Privacy OSINT Local",
                "version": "0.1"
            }).encode()
            return self.send_data(200, data, "application/json; charset=utf-8")

        if path not in FILES:
            return self.send_data(404, b"Not found", "text/plain; charset=utf-8")

        filename, content_type = FILES[path]
        try:
            data = (ROOT / filename).read_bytes()
            self.send_data(200, data, content_type)
        except OSError:
            self.send_data(500, b"File unavailable", "text/plain; charset=utf-8")

    def log_message(self, fmt, *args):
        print("[Privacy OSINT]", fmt % args)

if __name__ == "__main__":
    print(f"Privacy OSINT disponible en http://{HOST}:{PORT}")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
