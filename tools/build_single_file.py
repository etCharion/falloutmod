#!/usr/bin/env python3
"""Sloučí aplikaci do jediného HTML souboru.

Vstup:  index.html + assets/* + data/modifikace.js
Výstup: dist/modifikace-zbrani.html — jeden soubor, který funguje offline;
                                      dá se poslat mailem nebo hodit na flashku
        dist/artifact.html          — tentýž obsah bez obalu <html>/<head>/<body>
                                      pro publikování jako Artifact

Spuštění:  python3 tools/build_single_file.py
"""

from __future__ import annotations

import re
from pathlib import Path

KOREN = Path(__file__).resolve().parent.parent
VYSTUP = KOREN / "dist"

ODKAZ_NA_STYL = re.compile(r'[ \t]*<link rel="stylesheet" href="([^"]+)"\s*/?>\n?')
ODKAZ_NA_SKRIPT = re.compile(r'[ \t]*<script src="([^"]+)"></script>\n?')


def nacti(relativni: str) -> str:
    return (KOREN / relativni).read_text(encoding="utf-8")


def vloz_zdroje(html: str) -> str:
    """Nahradí odkazy na CSS a JS jejich obsahem."""

    def styl(shoda: re.Match) -> str:
        return "<style>\n" + nacti(shoda.group(1)).rstrip() + "\n</style>\n"

    def skript(shoda: re.Match) -> str:
        return "<script>\n" + nacti(shoda.group(1)).rstrip() + "\n</script>\n"

    html = ODKAZ_NA_STYL.sub(styl, html)
    html = ODKAZ_NA_SKRIPT.sub(skript, html)

    zbyle = re.findall(r'(?:href|src)="((?!data:|https?:|#)[^"]+)"', html)
    if zbyle:
        raise SystemExit(f"Zůstaly nevložené externí soubory: {', '.join(set(zbyle))}")
    return html


def vyrizni(html: str) -> str:
    """Obsah pro Artifact — bez <html>, <head> a <body>, ty doplní platforma."""
    hlava = re.search(r"<head>(.*?)</head>", html, re.S).group(1)
    telo = re.search(r"<body>(.*?)</body>", html, re.S).group(1)

    titulek = re.search(r"<title>.*?</title>", hlava, re.S).group(0)
    styly = "\n".join(re.findall(r"<style>.*?</style>", hlava, re.S))

    return (
        titulek
        + "\n"
        + styly
        + "\n"
        + "\n".join(radek[4:] if radek.startswith("    ") else radek for radek in telo.split("\n"))
    ).strip() + "\n"


def main() -> int:
    html = vloz_zdroje(nacti("index.html"))
    VYSTUP.mkdir(exist_ok=True)

    cela = VYSTUP / "modifikace-zbrani.html"
    cela.write_text(html, encoding="utf-8")

    artefakt = VYSTUP / "artifact.html"
    artefakt.write_text(vyrizni(html), encoding="utf-8")

    for cesta in (cela, artefakt):
        print(f"{cesta.relative_to(KOREN)}  {cesta.stat().st_size / 1024:.0f} kB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
