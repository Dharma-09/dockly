"""Store dashboard backgrounds beside the local agent config."""
import base64
import hashlib
import re
import tempfile
from io import BytesIO
from pathlib import Path

from PIL import Image

from .config import CONFIG_PATH

MAX_BYTES = 1_500_000
_FOLDER = CONFIG_PATH.parent / (CONFIG_PATH.stem + "-wallpapers")


def path_for(image_id: str) -> Path | None:
    if re.fullmatch(r"[a-f0-9]{64}", image_id):
        return _FOLDER / f"{image_id}.jpg"
    return None


def library():
    files = (p for p in _FOLDER.glob("*.jpg") if path_for(p.stem) and p.is_file())
    return [p.stem for p in sorted(files, key=lambda p: p.stat().st_mtime, reverse=True)]


def store(encoded: str) -> str:
    if not isinstance(encoded, str) or len(encoded) > ((MAX_BYTES + 2) // 3) * 4:
        raise ValueError("Wallpaper is too large")
    data = base64.b64decode(encoded, validate=True)
    if len(data) > MAX_BYTES:
        raise ValueError("Wallpaper is too large")
    if not data.startswith(b"\xff\xd8\xff") or not data.endswith(b"\xff\xd9"):
        raise ValueError("Wallpaper must be a JPEG image")
    try:
        with Image.open(BytesIO(data), formats=["JPEG"]) as image:
            if max(image.size) > 2400:
                raise ValueError("Wallpaper dimensions are too large")
            image.load()
    except (OSError, Image.DecompressionBombError) as error:
        raise ValueError("Wallpaper could not be decoded") from error
    image_id = hashlib.sha256(data).hexdigest()
    dest = path_for(image_id)
    if not dest.is_file():
        _FOLDER.mkdir(mode=0o700, parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=_FOLDER, delete=False) as temp:
            temp.write(data)
        source = Path(temp.name)
        try:
            source.replace(dest)
        finally:
            source.unlink(missing_ok=True)
    return image_id
