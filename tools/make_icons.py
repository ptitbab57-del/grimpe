"""Génère les icônes de l'appli (une prise stylisée sur fond craie)."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "app" / "icons"
BG = (238, 240, 238)
HOLD = (39, 71, 214)
BOLT = (31, 36, 40)


def icon(size: int) -> Image.Image:
    img = Image.new("RGB", (size, size), BG)
    d = ImageDraw.Draw(img)
    s = size / 100
    # prise : forme organique arrondie
    d.rounded_rectangle([18 * s, 30 * s, 82 * s, 72 * s], radius=21 * s, fill=HOLD)
    d.ellipse([28 * s, 22 * s, 64 * s, 50 * s], fill=HOLD)
    # vis de fixation
    d.ellipse([46 * s, 46 * s, 56 * s, 56 * s], fill=BOLT)
    return img


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    icon(192).save(OUT / "icon-192.png")
    icon(512).save(OUT / "icon-512.png")
    icon(180).save(OUT / "apple-touch-icon.png")
    print("icônes écrites dans", OUT)
