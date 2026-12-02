#!/usr/bin/env python3
"""Cuts the 404 game's fonts down to the characters it uses (about 175 KB -> about 20 KB).

The game loads Inter 500/600 and Space Grotesk 600/700 from Google Fonts. Google serves one variable
file per family and subset, so this pins each file to the weights above and keeps only the glyphs that
game.html (plus the Azerbaijani alphabet and printable ASCII) needs. Each subset keeps Google's own
unicode-range, so a character Google's file never covered (arrows, emoji) still falls back as before.

Only needed if the game's text changes to use a new character:
  pip install fonttools brotli
  # the four files Google's CSS lists for Inter / Space Grotesk, weights 500..700:
  curl -o src/inter-latin.woff2 https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2
  curl -o src/inter-ext.woff2 https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa25L7SUc.woff2
  curl -o src/sg-latin.woff2 https://fonts.gstatic.com/s/spacegrotesk/v22/V8mDoQDjQSkFtoMM3T6r8E7mPbF4Cw.woff2
  curl -o src/sg-ext.woff2 https://fonts.gstatic.com/s/spacegrotesk/v22/V8mDoQDjQSkFtoMM3T6r8E7mPb94C-s0.woff2
  python3 scripts/toplari-partlat/subset-fonts.py src
then `node scripts/toplari-partlat/build.mjs`.
"""
import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

here = Path(__file__).parent
src = Path(sys.argv[1])
out = here.parent.parent / "public" / "toplari-partlat" / "a"

# Google's unicode-range for the "latin" and "latin-ext" subsets (the same for both families).
RANGES = {
    "latin": "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    "ext": "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
}
# (css family, file prefix, weights the game loads)
FAMILIES = [("Inter", "inter", (500, 600)), ("Space Grotesk", "sg", (600, 700))]


def expand(spec):
    cps = set()
    for part in spec.split(","):
        a, _, b = part.strip()[2:].partition("-")
        cps.update(range(int(a, 16), int(b or a, 16) + 1))
    return cps


def compact(cps):
    ranges, cps = [], sorted(cps)
    for cp in cps:
        if ranges and cp == ranges[-1][1] + 1:
            ranges[-1][1] = cp
        else:
            ranges.append([cp, cp])
    return ",".join(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in ranges)


# Everything the game can print: its own text, printable ASCII and the Azerbaijani alphabet.
html = re.sub(r"\s", " ", (here / "game.html").read_text(encoding="utf8"))
used = {ord(c) for c in html} | set(range(0x20, 0x7F)) | {ord(c) for c in "ƏəĞğİıŞşÇçÖöÜü"}

css = []
for family, prefix, weights in FAMILIES:
    for subset_name, file_part in (("latin", ""), ("ext", "-ext")):
        source = src / f"{prefix}-{'latin' if subset_name == 'latin' else 'ext'}.woff2"
        for weight in weights:
            font = TTFont(source)
            wanted = used & expand(RANGES[subset_name]) & set(font.getBestCmap())
            axes = {a.axisTag: a.defaultValue for a in font["fvar"].axes}
            axes["wght"] = weight
            instantiateVariableFont(font, axes, inplace=True)
            opts = subset.Options()
            opts.flavor = "woff2"
            opts.name_IDs = []
            opts.notdef_outline = True
            subsetter = subset.Subsetter(opts)
            subsetter.populate(unicodes=wanted)
            subsetter.subset(font)
            name = f"{prefix}{file_part}-{weight}.woff2"
            subset.save_font(font, out / name, opts)
            print(f"{name}: {(out / name).stat().st_size} bytes, {len(wanted)} characters")
            css.append(
                f'@font-face{{font-family:"{family}";font-weight:{weight};font-display:swap;'
                f'src:url(a/{name}) format("woff2");unicode-range:{compact(wanted)}}}'
            )

(here / "fonts.css").write_text("\n".join(css) + "\n", encoding="utf8")
