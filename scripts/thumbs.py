from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "archive" / "images"
TARGET = ROOT / "archive" / "thumbs"
HEIGHT = 720
QUALITY = 80
EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tif", ".tiff"}


def main():
    TARGET.mkdir(exist_ok=True)
    sources = [p for p in sorted(SOURCE.iterdir()) if p.suffix.lower() in EXTENSIONS]
    expected = {f"{p.name}.webp" for p in sources}

    for stale in TARGET.glob("*.webp"):
        if stale.name not in expected:
            stale.unlink()
            print(f"removed {stale.name}")

    for source in sources:
        thumb = TARGET / f"{source.name}.webp"
        if thumb.exists() and thumb.stat().st_mtime >= source.stat().st_mtime:
            continue
        with Image.open(source) as image:
            image = ImageOps.exif_transpose(image)
            if image.mode not in ("RGB", "RGBA"):
                image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
            if image.height > HEIGHT:
                width = round(image.width * HEIGHT / image.height)
                image = image.resize((width, HEIGHT), Image.LANCZOS)
            image.save(thumb, "WEBP", quality=QUALITY, method=6)
        print(f"{source.name} -> {thumb.name} ({thumb.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
