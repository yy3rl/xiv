import json
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "archive" / "images"
VARIANTS = [
    (ROOT / "archive" / "thumbs", 720, 80),
    (ROOT / "archive" / "large", 1600, 85),
]
SIZES = ROOT / "_data" / "image_sizes.json"
EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tif", ".tiff"}


def render(source, target, height, quality):
    with Image.open(source) as image:
        image = ImageOps.exif_transpose(image)
        if image.mode not in ("RGB", "RGBA"):
            image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
        if image.height > height:
            width = round(image.width * height / image.height)
            image = image.resize((width, height), Image.LANCZOS)
        image.save(target, "WEBP", quality=quality, method=6)
    print(f"{source.name} -> {target.parent.name}/{target.name} ({target.stat().st_size // 1024} KB)")


def main():
    sources = [p for p in sorted(SOURCE.iterdir()) if p.suffix.lower() in EXTENSIONS]
    expected = {f"{p.name}.webp" for p in sources}

    for folder, height, quality in VARIANTS:
        folder.mkdir(exist_ok=True)
        for stale in folder.glob("*.webp"):
            if stale.name not in expected:
                stale.unlink()
                print(f"removed {folder.name}/{stale.name}")
        for source in sources:
            target = folder / f"{source.name}.webp"
            if target.exists() and target.stat().st_mtime >= source.stat().st_mtime:
                continue
            render(source, target, height, quality)

    sizes = {}
    for source in sources:
        with Image.open(source) as image:
            width, height = ImageOps.exif_transpose(image).size
        sizes[source.name] = [width, height]
    SIZES.write_text(json.dumps(sizes, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
