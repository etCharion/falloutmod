#!/usr/bin/env python3
"""Vytvoří assets/fonts.css se zabudovanými (data URI) podmnožinami písem.

Aplikace musí fungovat i offline a po otevření přes file:// — proto se písma
nestahují z CDN, ale vkládají se přímo do CSS jako woff2 v base64.
Použitá písma: DejaVu Sans / DejaVu Sans Mono (licence Bitstream Vera, volná
pro redistribuci i úpravy).

Spuštění:  python3 tools/make_fonts.py
"""

from __future__ import annotations

import base64
import io
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

KOREN = Path(__file__).resolve().parent.parent
VYSTUP = KOREN / "assets" / "fonts.css"

# Zdrojová písma: (soubor, název rodiny v CSS, váha, styl)
PISMA = [
    ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "FMSans", 400, "normal"),
    ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "FMSans", 700, "normal"),
    ("/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf", "FMMono", 400, "normal"),
    ("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf", "FMMono", 700, "normal"),
]


def znaky() -> str:
    """Rozsah znaků: ASCII + Latin-1 + Latin Extended-A (čeština) + symboly."""
    body = set()
    body.update(range(0x20, 0x7F))  # ASCII
    body.update(range(0xA0, 0x100))  # Latin-1 Supplement
    body.update(range(0x100, 0x180))  # Latin Extended-A — háčky a čárky
    body.update(
        [
            0x2013,  # – en dash (v tabulce znamená "nic")
            0x2014,  # — em dash
            0x2018,
            0x2019,
            0x201A,
            0x201C,
            0x201D,
            0x201E,  # české uvozovky
            0x2020,
            0x2022,  # •
            0x2026,  # …
            0x2039,
            0x203A,
            0x2044,
            0x2192,  # →
            0x2193,  # ↓
            0x2191,  # ↑
            0x2212,  # − minus (používá zdrojová tabulka)
            0x221E,
            0x2248,
            0x2260,
            0x2264,
            0x2265,
            0x25B2,
            0x25B8,  # ▸
            0x25BC,
            0x25BE,  # ▾
            0x25C6,
            0x25C8,  # ◈ ikona kostky poškození
            0x25CF,
            0x2713,  # ✓
            0x2715,
            0x2716,
            0x00D7,  # ×
        ]
    )
    return "".join(chr(k) for k in sorted(body))


def podmnozina(cesta: str) -> bytes:
    font = TTFont(cesta)
    moznosti = subset.Options()
    moznosti.flavor = "woff2"
    moznosti.desubroutinize = True
    moznosti.layout_features = ["kern", "liga", "locl", "ccmp", "mark", "mkmk"]
    moznosti.notdef_outline = False
    moznosti.name_IDs = ["*"]
    moznosti.name_legacy = False
    moznosti.recalc_bounds = True

    subsetter = subset.Subsetter(options=moznosti)
    subsetter.populate(text=znaky())
    subsetter.subset(font)

    vyrovnavaci = io.BytesIO()
    font.save(vyrovnavaci)
    font.close()
    return vyrovnavaci.getvalue()


def main() -> int:
    chybi = [c for c, *_ in PISMA if not Path(c).exists()]
    if chybi:
        print("Chybí zdrojová písma:", *chybi, sep="\n  ", file=sys.stderr)
        print("\nNa Debianu/Ubuntu: apt-get install fonts-dejavu-core", file=sys.stderr)
        return 1

    casti = [
        "/* Generováno skriptem tools/make_fonts.py — needitujte ručně. */",
        "/* DejaVu Sans / DejaVu Sans Mono, licence Bitstream Vera + Arev. */",
        "",
    ]
    celkem = 0
    for cesta, rodina, vaha, styl in PISMA:
        data = podmnozina(cesta)
        celkem += len(data)
        b64 = base64.b64encode(data).decode("ascii")
        casti.append(
            "@font-face {\n"
            f"  font-family: '{rodina}';\n"
            f"  font-style: {styl};\n"
            f"  font-weight: {vaha};\n"
            "  font-display: block;\n"
            f"  src: url(data:font/woff2;base64,{b64}) format('woff2');\n"
            "}"
        )
        print(f"  {Path(cesta).name:32s} → {rodina} {vaha}  {len(data)/1024:6.1f} kB")

    VYSTUP.parent.mkdir(parents=True, exist_ok=True)
    VYSTUP.write_text("\n".join(casti) + "\n", encoding="utf-8")
    print(f"\nZapsáno {VYSTUP.relative_to(KOREN)} — písma celkem {celkem/1024:.1f} kB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
