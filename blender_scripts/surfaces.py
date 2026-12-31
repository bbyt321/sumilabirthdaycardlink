"""Small seamless texture sheets for the harbour. No online assets required."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

RNG = np.random.default_rng(2104)


def noise(scale, size=512):
    # Interpolate over a wrapped lattice to avoid seams on tiled surfaces.
    grid = RNG.random((scale, scale)).astype('f')
    x = np.arange(size) * scale / size
    i = np.floor(x).astype(int)
    f = x - i
    f = f * f * (3 - 2 * f)
    a = grid[:, i] * (1 - f) + grid[:, (i + 1) % scale] * f
    return (a[i] * (1 - f[:, None]) + a[(i + 1) % scale] * f[:, None]) - .5


def rgb(a):
    return Image.fromarray(np.clip(a, 0, 255).astype('uint8'))


def make_surfaces(folder):
    folder.mkdir(exist_ok=True, parents=True)
    y, x = np.indices((512, 512))
    grain = noise(512)
    dirt = 11 * noise(9) + 9 * noise(32) + 10 * noise(128)
    for name, base, span in [('stone', [186, 178, 162], 128), ('wood', [162, 113, 76], 256),
                             ('road', [68, 71, 78], 0)]:
        v = dirt + grain * (29 if span else 45)
        if span:
            h = 64 if span == 128 else 32
            u = (x + y // h * span // 2) % 512
            v += RNG.normal(0, 7, (512 // h, 512 // span))[y // h, u // span]
            v -= ((u % span <= 1) | (y % h <= 1)) * 48
            v += ((u % span == 2) | (y % h == 2)) * 16
            if name == 'wood':
                v += 38 * noise(220)[y, x // 18]
                v -= (((u % span - 7)**2 + (y % h - 8)**2) < 5) * 90
        rgb(np.array(base) + v[:, :, None]).save(folder / (name + '.png'))

    glass = Image.new('RGB', (512, 512), '#303b50')
    light = Image.new('RGB', (512, 512))
    d, e = ImageDraw.Draw(glass), ImageDraw.Draw(light)
    for row in range(8):
        tone = RNG.integers(-8, 16)
        for col in range(16):
            i, j = col * 32, row * 64
            a = tone + RNG.integers(-24, 30)
            d.rectangle((i, j, i+31, j+58), (66, 87, 100))
            d.rectangle((i+1, j+1, i+29, j+45), (119+a, 161+a, 181+a))
            d.line((i, j, i+31, j), '#bed3d4', 2)
            d.line((i+1, j+1, i+1, j+56), '#aec1c2', 2)
            d.rectangle((i+3, j+2, i+29, j+RNG.integers(3, 19)), (96+a, 124+a, 144+a))
            if RNG.random() < .38:
                tint = RNG.choice(['#ffd792', '#ffb668', '#b7f3ff', '#fcf2cb', '#7ad1fb'])
                e.rectangle((i+3, j+7, i+28, j+43), tint)
                e.line((i+17, j+21, i+17, j+43), '#423538', 2)
                e.rectangle((i+3, j+39, i+RNG.integers(6, 22), j+43), '#563239')
    glass.save(folder / 'glass.png')
    light.save(folder / 'lights.png')

    signs = Image.new('RGB', (1024, 1024))
    d = ImageDraw.Draw(signs)
    def font(names, pt):
        for path in names:
            if Path(path).exists():
                return ImageFont.truetype(path, pt)
        return ImageFont.load_default(size=pt)
    han = font(['/System/Library/Fonts/STHeiti Medium.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'], 70)
    roman = font(['/System/Library/Fonts/Supplemental/Arial Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'], 45)
    for i, (zh, en, bg) in enumerate([
        ('中環碼頭', 'CENTRAL PIER   7', '#11635e'), ('尖沙咀', 'TSIM SHA TSUI', '#175975'),
        ('港灣茶室', 'HARBOUR  TEA', '#994031'), ('海風冰室', 'SEA BREEZE CAFE', '#166c73'),
        ('金星餅家', 'GOLD STAR BAKERY', '#932c48'), ('天際', 'SKYLINE', '#413a79'),
        ('灣仔', 'WAN CHAI', '#255c50'), ('星光大道', 'AVENUE OF STARS', '#273d61')]):
        j = i * 128
        d.rectangle((0,j,1023,j+127), bg)
        d.rectangle((10,j+9,1013,j+118), outline='#ffe9bc', width=3)
        d.text((200,j+67), zh, '#fff4d6', font=han, anchor='mm')
        d.line((383,j+29,383,j+98), '#ffa959', 4)
        d.text((693,j+65), en, '#ffefcd', font=roman, anchor='mm')
    signs.save(folder / 'signs.png')
    heights = sum(noise(k) / k**.65 for k in (6, 12, 24, 48, 96, 192))
    gx = np.roll(heights, 1, axis=1) - np.roll(heights, -1, axis=1)
    gy = np.roll(heights, 1, axis=0) - np.roll(heights, -1, axis=0)
    clouds = sum(noise(k) / (k**.62) for k in (4, 8, 16, 32, 64, 128, 256))
    rgb(np.stack([128 + gx * 1650, 128 + gy * 1650, 128 + clouds * 415], axis=-1)).save(folder / 'ripples.webp', quality=96)
