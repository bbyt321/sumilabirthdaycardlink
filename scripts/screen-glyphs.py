"""Extract the LED wordmarks' reusable SVG glyph paths. Requires fonttools and brotli.

Run from the project root with NotoSansCJKtc-Bold.otf and its Sans/LICENSE
from https://github.com/notofonts/noto-cjk as the two arguments.
"""
import json
import sys
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont


def outlines(font, chars):
    cmap = font.getBestCmap()
    glyphs = font.getGlyphSet()
    for char in chars:
        glyph = glyphs[cmap[ord(char)]]
        pen = SVGPathPen(glyphs, ntos=lambda n: str(round(n)))
        glyph.draw(pen)
        bounds = BoundsPen(glyphs)
        glyph.draw(bounds)
        yield char, [glyph.width, *map(round, bounds.bounds), pen.getCommands()]


latin = TTFont('docs/fonts/barlow-extra-bold.woff2')
chinese = TTFont(sys.argv[1])
assert latin['head'].unitsPerEm == chinese['head'].unitsPerEm == 1000
glyphs = dict(outlines(latin, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!:/-’—'))
glyphs.update(outlines(chinese, sorted(set('香港維多利亞天星小輪幻彩海風生日快樂新年跨倒數恭喜發財復活節端午中秋聖誕時分秒'))))
Path('assets/screen-glyphs.json').write_text(json.dumps(glyphs, ensure_ascii=False, indent=1)+'\n')
copyright = chinese['name'].getDebugName(0)
Path('public/Noto-CJK-LICENSE.txt').write_text(copyright+'\n\n'+Path(sys.argv[2]).read_text())
