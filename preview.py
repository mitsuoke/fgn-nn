"""Loopback-only preview of the two homepages and existing pages. Python 3."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
import argparse
import os
import re
import webbrowser
import threading

ROOT = Path(__file__).resolve().parent
PORT = 4178
LOCAL_CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
             "img-src 'self' data:; font-src 'self'; connect-src 'self'; media-src 'self'; "
             "frame-src 'self'; object-src 'none'; form-action 'none'; base-uri 'self'; frame-ancestors 'self'")
VIDEO_RANGE = re.compile(r"bytes=([0-9]{0,20})-([0-9]{0,20})")


class Preview(SimpleHTTPRequestHandler):
    def list_directory(self, path):
        self.send_error(404)

    def send_error(self, code, message=None, explain=None):
        error_page = ROOT / '404.html'
        if code != 404 or not error_page.is_file():
            return super().send_error(code, message, explain)

        content = error_page.read_bytes()
        self.send_response(404)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(content)

    def end_headers(self):
        if self.serving_video:
            self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Security-Policy', LOCAL_CSP)
        self.send_header('X-Robots-Tag', 'noindex, nofollow')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    serving_video = False

    def send_head(self):
        self.serving_video = False
        self.video_bytes_remaining = None
        path = unquote(urlsplit(self.path).path)
        if path == '/forms/bitrix.html':
            self.path = '/assets/home/local-form.html'
        elif (any(segment.startswith('.') for segment in path.split('/') if segment)
              or Path(path).suffix.lower() not in {'','.html','.js','.css','.webp','.svg','.png','.jpg','.ttf','.json','.ico','.xml','.txt','.mp4'}
              or path.startswith(('/scripts/','/node_modules/'))):
            self.send_error(404)
            return

        if Path(path).suffix.lower() == '.mp4':
            video = Path(self.translate_path(self.path))
            self.serving_video = video.is_file()
            requested_range = VIDEO_RANGE.fullmatch(self.headers.get('Range', '').strip())
            if self.serving_video and self.command == 'GET' and requested_range and any(requested_range.groups()):
                return self.send_video_range(video, *requested_range.groups())

        return super().send_head()

    def send_video_range(self, video, first, last):
        try:
            source = video.open('rb')
        except OSError:
            self.send_error(404)
            return None

        stats = os.fstat(source.fileno())
        modified = self.date_time_string(stats.st_mtime)
        if_range = self.headers.get('If-Range')
        if if_range is not None and if_range != modified:
            source.close()
            return super().send_head()

        size = stats.st_size
        if first:
            start = int(first)
            end = min(int(last), size - 1) if last else size - 1
        else:
            start = max(size - int(last), 0)
            end = size - 1

        if start > end:
            source.close()
            self.send_response(416)
            self.send_header('Content-Range', f'bytes */{size}')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return None

        source.seek(start)
        self.video_bytes_remaining = end - start + 1
        self.send_response(206)
        self.send_header('Content-Type', 'video/mp4')
        self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        self.send_header('Content-Length', str(self.video_bytes_remaining))
        self.send_header('Last-Modified', modified)
        self.end_headers()
        return source

    def copyfile(self, source, outputfile):
        remaining = self.video_bytes_remaining
        if remaining is None:
            return super().copyfile(source, outputfile)

        while remaining:
            chunk = source.read(min(remaining, 64 * 1024))
            if not chunk:
                break
            outputfile.write(chunk)
            remaining -= len(chunk)


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('--open', action='store_true')
    args.add_argument('--port', type=int, default=PORT)
    options = args.parse_args()
    handler = partial(Preview, directory=str(ROOT))
    server = ThreadingHTTPServer(('127.0.0.1', options.port), handler)
    url = f'http://127.0.0.1:{server.server_port}/'
    print('FG Nutrition — ' + url + '  |  ' + url + 'shop/', flush=True)
    if options.open:
        threading.Timer(.25, webbrowser.open, args=(url,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
