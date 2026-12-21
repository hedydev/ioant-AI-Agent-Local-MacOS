#!/usr/bin/env python3
"""Serve only the Black Relay OTA files over an owner-scoped Tailscale Serve route."""
import argparse
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
from urllib.parse import urlsplit

ASSETS = {
    "index.html": "text/html; charset=utf-8",
    "manifest.plist": "application/xml; charset=utf-8",
    "Black-Relay.ipa": "application/octet-stream",
}


def make_handler(directory, login):
    assets = {name: ((directory / name).resolve(strict=True), mime) for name, mime in ASSETS.items()}
    if any(path.parent != directory or not path.is_file() for path, _ in assets.values()):
        raise ValueError("unexpected OTA asset storage")

    class OTAHandler(BaseHTTPRequestHandler):
        def log_message(self, _format, *args):
            return

        def do_HEAD(self):
            self.respond(False)

        def do_GET(self):
            self.respond(True)

        def respond(self, body):
            if self.headers.get_all("Tailscale-User-Login") != [login]:
                self.send_error(HTTPStatus.FORBIDDEN)
                return
            url = urlsplit(self.path)
            path = url.path
            if path.startswith("/black-relay-ota/"):
                path = path.removeprefix("/black-relay-ota")
            if path == "/black-relay-ota":
                path = "/"
            name = "index.html" if path == "/" else path.removeprefix("/")
            if url.query or name not in assets:
                self.send_error(HTTPStatus.NOT_FOUND)
                return
            file, content_type = assets[name]
            with file.open("rb") as stream:
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", content_type)
                self.send_header("Content-Length", str(file.stat().st_size))
                self.send_header("Cache-Control", "private, no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                if body:
                    shutil.copyfileobj(stream, self.wfile)

    return OTAHandler


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--directory", required=True, type=Path)
    cli.add_argument("--owner", required=True)
    cli.add_argument("--port", type=int, default=18547)
    args = cli.parse_args()
    ThreadingHTTPServer(("127.0.0.1", args.port),
                        make_handler(args.directory.resolve(strict=True), args.owner)).serve_forever()
