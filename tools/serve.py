"""Yerel önizleme sunucusu. Yalnızca bu bilgisayardan erişilir.

    python tools/serve.py [port] [--ac]

--ac verilirse site varsayılan tarayıcıda açılır. Port doluysa sıradaki boş port kullanılır.
"""
import functools
import http.server
import os
import sys
import threading
import webbrowser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".svg": "image/svg+xml",
        ".webp": "image/webp",
    }

    def end_headers(self):
        # Geliştirirken değişiklikler hemen görünsün; görseller önbellekte kalabilir.
        is_image = self.path.split("?")[0].endswith((".webp", ".svg"))
        self.send_header("Cache-Control", "max-age=3600" if is_image else "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass


class Server(http.server.ThreadingHTTPServer):
    # Windows'ta aynı portu iki sunucunun birden dinlemesini engeller.
    allow_reuse_address = os.name != "nt"
    # Tarayıcı modülleri aynı anda ister; varsayılan 5 bağlantılık sıra kısa kalabilir.
    request_queue_size = 64


def open_server(first):
    handler = functools.partial(Handler, directory=ROOT)
    for port in range(first, first + 20):
        try:
            return Server(("127.0.0.1", port), handler)
        except OSError:
            continue
    raise SystemExit("Boş port bulunamadı. Örneğin şöyle deneyin: python tools/serve.py 9000")


def main():
    numbers = [arg for arg in sys.argv[1:] if arg.isdigit()]
    server = open_server(int(numbers[0]) if numbers else 8420)
    url = f"http://localhost:{server.server_address[1]}/"
    print(f"Anka Kuşu mağazası açık: {url}\nKapatmak için bu pencereyi kapatın ya da Ctrl+C'ye basın.", flush=True)
    if "--ac" in sys.argv:
        threading.Timer(0.6, webbrowser.open, args=(url,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    main()
