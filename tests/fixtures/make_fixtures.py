"""Images de test générées (dans tests/fixtures/out/, ignoré par git)."""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent / "out"
BEIGE = (200, 180, 150)
YELLOW = (230, 200, 30)
BLUE = (30, 60, 220)

# 8 prises jaunes et 6 bleues, en fractions de la largeur/hauteur
YELLOW_HOLDS = [(0.30, 0.92), (0.55, 0.82), (0.35, 0.70), (0.62, 0.60), (0.40, 0.48), (0.58, 0.37), (0.42, 0.24), (0.52, 0.10)]
BLUE_HOLDS = [(0.15, 0.85), (0.80, 0.75), (0.20, 0.55), (0.85, 0.45), (0.18, 0.30), (0.80, 0.15)]


def wall(path: Path, size=(900, 1350), holds=YELLOW_HOLDS, others=BLUE_HOLDS, crop=0.0):
    w, h = size
    img = Image.new("RGB", size, BEIGE)
    d = ImageDraw.Draw(img)
    r = int(w * 0.03)
    for fx, fy in holds:
        d.ellipse([fx * w - r, fy * h - r, fx * w + r, fy * h + r], fill=YELLOW)
    for fx, fy in others:
        d.ellipse([fx * w - r, fy * h - r, fx * w + r, fy * h + r], fill=BLUE)
    if crop:
        cw, ch = int(w * crop), int(h * crop)
        img = img.crop((cw, ch, w - cw // 2, h - ch // 2))
    img.save(path, "JPEG", quality=92)


def big_rotated(path: Path):
    """Photo 8000×6000 stockée en paysage avec l'orientation EXIF 6 (à afficher en portrait)."""
    img = Image.new("RGB", (8000, 6000), BEIGE)
    ImageDraw.Draw(img).rectangle([0, 0, 800, 600], fill=BLUE)
    exif = Image.Exif()
    exif[0x0112] = 6
    img.save(path, "JPEG", quality=70, exif=exif.tobytes())


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    targets = {
        "wall.jpg": lambda p: wall(p),
        "wall-crop.jpg": lambda p: wall(p, crop=0.05),
        "wall-blue-only.jpg": lambda p: wall(p, holds=[], others=BLUE_HOLDS),
        "big-rotated.jpg": big_rotated,
    }
    for name, fn in targets.items():
        p = OUT / name
        if not p.exists():
            fn(p)
    return OUT


if __name__ == "__main__":
    print(build())
