"""Bake linear data maps for the harbour shaders with the Blender Python environment."""
from pathlib import Path
from math import cos, sin, pi

import numpy as np
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / 'assets' / 'models'
N = 512
rng = np.random.default_rng(17047)
y, x = np.indices((N, N))


def field(cols, rows=None):
    """Periodic lattice with independent horizontal and vertical frequencies."""
    rows = rows or cols
    grid = rng.random((rows, cols)) - .5
    def axis(n):
        t = np.arange(N) * n / N
        i = t.astype(int)
        f = t - i
        return i, (i + 1) % n, f * f * (3 - 2 * f)
    a, b, u = axis(cols)
    c, d, v = axis(rows)
    band = grid[:, a] * (1 - u) + grid[:, b] * u
    return band[c] * (1 - v[:, None]) + band[d] * v[:, None]


def cuts(count, length, spread, branches):
    # Offset copies continue the same mark across a tile boundary.
    img = Image.new('L', (N * 2, N * 2))
    draw = ImageDraw.Draw(img)
    for _ in range(count):
        center = rng.uniform(0, N, 2)
        angle = rng.uniform(-pi, pi)
        for _ in range(rng.integers(1, branches + 1)):
            p = center + rng.normal(0, 2, 2)
            a = angle + rng.normal(0, .07)
            step = rng.uniform(.15, 1.) * length / 8
            pts = [p]
            for _ in range(8):
                a += rng.normal(0, spread)
                p = p + step * np.array([cos(a), sin(a)])
                pts.append(p)
            value = int(rng.uniform(80, 256))
            width = int(rng.choice([1, 2, 2, 3]))
            lo, hi = np.min(pts, axis=0), np.max(pts, axis=0)
            for dx in (-N, 0, N):
                for dy in (-N, 0, N):
                    if np.all(hi + (dx, dy) >= -2) and np.all(lo + (dx, dy) <= N + 2):
                        draw.line([tuple(2 * (p + (dx, dy))) for p in pts], value, width)
    return np.asarray(img.resize((N, N), Image.Resampling.LANCZOS)) / 255.


def write(name, *channels):
    data = np.stack(channels, axis=-1).clip(0, 1)
    # Lossless coding avoids chroma subsampling of unrelated scalar fields.
    Image.fromarray(np.round(255 * data).astype('uint8')).save(OUT / (name + '.webp'), lossless=True)


def ground(name, height, tone, rough):
    def slope(axis):
        return .5 + (np.roll(height, 1, axis) - np.roll(height, -1, axis)) * .5
    write(name, slope(1), slope(0), tone, rough)


def bake():
    sand = field(512)
    mineral = field(185) + .5 * field(81)
    pit = np.maximum(0, .16 - rng.random((N, N))) * 4
    stains = field(6) + .65 * field(16) + .4 * field(39)
    scuff = cuts(100, 50, .065, 4)
    # A four-metre tile of half-bond split granite with chamfered edges.
    u = (x + y // 64 * 64) % N
    tile = rng.normal(0, .038, (8, 4))[y // 64, u // 128]
    dist = np.minimum(np.abs((u + .5) % 128 - 64) * -1 + 64, 32 - np.abs((y + .5) % 64 - 32))
    edge = np.clip(1 - (dist + mineral * .9 + sand * .42) / 2.7, 0, 1)
    chips = edge * np.maximum(0, field(100))
    dirt = stains * .095 + mineral * .07 + sand * .108 - pit * .15
    ground('granite', .065 * mineral + .043 * sand - .33 * edge - .18 * chips - .055 * pit - .09 * scuff,
           .57 + tile + dirt - .39 * edge - .16 * chips + .09 * scuff,
           .61 + .12 * stains + .11 * sand + .27 * edge - .18 * scuff)
    tar = cuts(14, 175, .59, 2)
    fines = field(310)
    grit = .16 * fines + .18 * sand + .06 * mineral - pit * .08
    ground('asphalt', .34 * grit - .1 * tar, .46 + grit + .09 * stains - .26 * tar,
           .79 + .18 * grit + .17 * stains - .29 * tar)
    # R scratches, G flaking enamel, B oxide/dirt, A long timber fibres.
    scratches = cuts(260, 53, .028, 4)
    flakes = np.clip((field(41) + .6 * mineral + .24 * sand - .479) * 6, 0, 1)
    grain = field(6, 198) + .49 * field(11, 401) + .32 * field(4, 55)
    wave = np.round(field(5) * 9 + field(12) * 3).astype(int)
    write('wear', scratches, flakes, .5 + .52 * stains + .16 * sand,
          .52 + .56 * grain[(y + wave) % N, x] + .08 * sand)


if __name__ == '__main__':
    bake()
