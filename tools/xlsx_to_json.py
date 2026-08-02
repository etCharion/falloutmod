#!/usr/bin/env python3
"""Převede tabulku modifikací z .xlsx na datové soubory aplikace.

Vstup:  data/zdroj/*.xlsx  (list "Modifikace" se záhlavím "Typ zbraně …")
Výstup: data/modifikace.json  — pro další nástroje
        data/modifikace.js    — totéž jako window.FALLOUT_DATA, aby aplikace
                                fungovala i po otevření přes file:// (fetch()
                                by tam narazil na CORS)

Přidání dalšího typu zbraní: doplňte řádky do stejného .xlsx (nebo přidejte
další .xlsx do data/zdroj/) a skript spusťte znovu.

Spuštění:  python3 tools/xlsx_to_json.py
"""

from __future__ import annotations

import datetime as dt
import json
import re
import sys
import unicodedata
from pathlib import Path

import openpyxl

KOREN = Path(__file__).resolve().parent.parent
ZDROJ = KOREN / "data" / "zdroj"
VYSTUP_JSON = KOREN / "data" / "modifikace.json"
VYSTUP_JS = KOREN / "data" / "modifikace.js"

# Záhlaví ve zdrojové tabulce → klíč v datech.
SLOUPCE = {
    "Typ zbraně": "typ",
    "Kategorie": "kategorie",
    "Modifikace": "nazev",
    "Úprava názvu": "upravaNazvu",
    "Účinky": "ucinky",
    "Váha": "vaha",
    "Cena": "cena",
    "Perky": "perky",
    "Zdroj": "zdroj",
    "Složitost": "slozitost",
    "Dovednost": "dovednost",
    "Vzácnost": "vzacnost",
}

POVINNE = ["Typ zbraně", "Kategorie", "Modifikace"]

# Pomlčka v buňce znamená "žádná hodnota", ne text.
PRAZDNE = {"", "-", "–", "—", "−", "n/a", "N/A"}


def cistit(hodnota) -> str | None:
    """Odstraní neviditelné znaky z přepisu a sjednotí prázdné hodnoty."""
    if hodnota is None:
        return None
    if isinstance(hodnota, (int, float)):
        return str(hodnota)
    text = unicodedata.normalize("NFC", str(hodnota))
    text = text.replace("​", "").replace("﻿", "")  # nulové mezery
    text = text.replace(" ", " ")  # nezlomitelná mezera
    text = re.sub(r"\s+", " ", text).strip()
    return None if text in PRAZDNE else text


def cislo(text: str | None) -> float | None:
    """'+0,5' → 0.5,  '−1' → -1.0,  '–' → None."""
    if text is None:
        return None
    normalizovany = text.replace("−", "-").replace("–", "-").replace(",", ".")
    nalez = re.search(r"[-+]?\d+(?:\.\d+)?", normalizovany)
    return float(nalez.group()) if nalez else None


def cele_cislo(text: str | None) -> int | None:
    hodnota = cislo(text)
    return int(hodnota) if hodnota is not None else None


def seznam_perku(text: str | None) -> list[dict]:
    """'Pošuk do zbraní 2, Věda! 3' → [{nazev, stupen, popis}, …]"""
    if text is None:
        return []
    polozky = []
    for kus in text.split(","):
        kus = kus.strip()
        if not kus:
            continue
        nalez = re.match(r"^(.*?)\s*(\d+)$", kus)
        if nalez:
            polozky.append(
                {"nazev": nalez.group(1).strip(), "stupen": int(nalez.group(2)), "popis": kus}
            )
        else:
            polozky.append({"nazev": kus, "stupen": None, "popis": kus})
    return polozky


def najit_zahlavi(list_) -> tuple[int, dict[int, str]]:
    """Najde řádek se záhlavím — tabulka má nad sebou nadpis a popis."""
    for radek in list_.iter_rows(min_row=1, max_row=30):
        hodnoty = {bunka.column: cistit(bunka.value) for bunka in radek}
        nazvy = {v for v in hodnoty.values() if v}
        if all(p in nazvy for p in POVINNE):
            return radek[0].row, {k: v for k, v in hodnoty.items() if v}
    raise SystemExit(
        f"V listu '{list_.title}' není záhlaví se sloupci: {', '.join(POVINNE)}"
    )


def nacist_sesit(cesta: Path) -> list[dict]:
    sesit = openpyxl.load_workbook(cesta, data_only=True)
    if "Modifikace" in sesit.sheetnames:
        list_ = sesit["Modifikace"]
    else:
        list_ = sesit.worksheets[0]

    cislo_zahlavi, zahlavi = najit_zahlavi(list_)
    nezname = sorted(set(zahlavi.values()) - set(SLOUPCE))
    if nezname:
        print(f"  ! neznámé sloupce (ignoruji): {', '.join(nezname)}", file=sys.stderr)

    zaznamy = []
    for radek in list_.iter_rows(min_row=cislo_zahlavi + 1):
        surove = {}
        for bunka in radek:
            nazev_sloupce = zahlavi.get(bunka.column)
            if nazev_sloupce and nazev_sloupce in SLOUPCE:
                surove[SLOUPCE[nazev_sloupce]] = cistit(bunka.value)

        if not surove.get("nazev") or not surove.get("kategorie"):
            continue  # prázdný nebo souhrnný řádek

        zaznamy.append(
            {
                "id": f"{len(zaznamy) + 1:03d}",
                "typ": surove.get("typ") or "Neurčeno",
                "kategorie": surove["kategorie"],
                "nazev": surove["nazev"],
                "upravaNazvu": surove.get("upravaNazvu"),
                "ucinky": surove.get("ucinky"),
                "vaha": surove.get("vaha"),
                "vahaCislo": cislo(surove.get("vaha")),
                "cena": surove.get("cena"),
                "cenaCislo": cislo(surove.get("cena")),
                "perky": surove.get("perky"),
                "perkySeznam": seznam_perku(surove.get("perky")),
                "slozitost": cele_cislo(surove.get("slozitost")),
                "dovednost": surove.get("dovednost"),
                "vzacnost": surove.get("vzacnost"),
                "zdroj": [z.strip() for z in (surove.get("zdroj") or "").split(";") if z.strip()],
            }
        )
    sesit.close()
    return zaznamy


def main() -> int:
    sesity = sorted(ZDROJ.glob("*.xlsx"))
    if not sesity:
        print(f"V {ZDROJ.relative_to(KOREN)} není žádný .xlsx soubor.", file=sys.stderr)
        return 1

    vsechny: list[dict] = []
    for cesta in sesity:
        print(f"Čtu {cesta.relative_to(KOREN)}")
        zaznamy = nacist_sesit(cesta)
        print(f"  → {len(zaznamy)} modifikací")
        vsechny.extend(zaznamy)

    # Přečíslovat po sloučení všech sešitů, ať jsou id v rámci dat jedinečná.
    for poradi, zaznam in enumerate(vsechny, start=1):
        zaznam["id"] = f"{poradi:03d}"

    kategorie: dict[str, int] = {}
    for zaznam in vsechny:
        kategorie[zaznam["kategorie"]] = kategorie.get(zaznam["kategorie"], 0) + 1

    data = {
        "meta": {
            "vygenerovano": dt.date.today().isoformat(),
            "zdrojoveSoubory": [c.name for c in sesity],
            "pocet": len(vsechny),
            "typy": sorted({z["typ"] for z in vsechny}),
            "kategorie": kategorie,
        },
        "modifikace": vsechny,
    }

    VYSTUP_JSON.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    VYSTUP_JS.write_text(
        "/* Generováno skriptem tools/xlsx_to_json.py — needitujte ručně.\n"
        "   Zdroj: data/zdroj/*.xlsx  */\n"
        "window.FALLOUT_DATA = "
        + json.dumps(data, ensure_ascii=False, indent=2)
        + ";\n",
        encoding="utf-8",
    )

    print(f"\nCelkem {len(vsechny)} modifikací v {len(kategorie)} kategoriích:")
    for nazev, pocet in sorted(kategorie.items(), key=lambda p: -p[1]):
        print(f"  {nazev:16s} {pocet:3d}")
    print(f"\nZapsáno {VYSTUP_JSON.relative_to(KOREN)} a {VYSTUP_JS.relative_to(KOREN)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
