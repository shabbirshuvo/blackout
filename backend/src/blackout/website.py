import mimetypes
from pathlib import Path

from starlette.datastructures import Headers
from starlette.responses import FileResponse
from starlette.staticfiles import NotModifiedResponse, StaticFiles

mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("application/manifest+json", ".webmanifest")


class Website(StaticFiles):
    """The finished build. Files that were packed before (.gz) are sent packed."""

    def file_response(self, full_path, stat_result, scope, status_code=200):
        path, asked = Path(full_path), Headers(scope=scope)
        # A fingerprint is in the name of these files, so they never change.
        fixed = path.parent.name == "assets"
        headers = {
            "Cache-Control": "public, max-age=31536000, immutable" if fixed else "no-cache",
            "Vary": "Accept-Encoding",
        }
        media_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        packed = path.with_name(path.name + ".gz")
        if "gzip" in asked.get("accept-encoding", "") and packed.is_file():
            path, stat_result = packed, packed.stat()
            headers["Content-Encoding"] = "gzip"
        response = FileResponse(path, status_code, headers, media_type, stat_result=stat_result)
        if self.is_not_modified(response.headers, asked):
            return NotModifiedResponse(response.headers)
        return response
