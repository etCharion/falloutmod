# Modifikace zbraní — Fallout 2d20

Dílenský katalog modifikací zbraní pro Fallout 2d20. Vznikl z tabulky
`modifikace_lehkych_zbrani.xlsx` a je připravený na doplnění dalších typů zbraní.

Aplikace je jedna statická stránka bez frameworku a bez sestavovacího kroku —
stačí otevřít `index.html` v prohlížeči, i bez internetu. Písma i data jsou
vložená přímo v souborech, takže funguje i z flashky nebo z Disku staženého do
telefonu.

## Co to umí

**Rychlé zorientování.** Modifikace jsou seskupené podle slotu (Těla, Hlavně,
Mířidel, …). Účinky nejsou jen text — každý se zobrazí jako barevný štítek:
zelený bonus, červený postih, jantarová změna (přepis poškození, jiná munice),
šedý štítek pro přidanou nebo odebranou vlastnost. Cena, váha a složitost stojí
v pravém sloupci pod sebou, takže se dají porovnávat očima.

**Filtrování.**

| Filtr | K čemu je |
| --- | --- |
| Hledání | Prohledá název, účinky i perky. Diakritika je jedno — `prubojna` najde `Průbojná`. Klávesa `/` skočí do pole. |
| Slot | Jeden nebo víc slotů zároveň. Číslo u žetonu říká, kolik modifikací v něm je. |
| Složitost max. | Posuvník podle toho, co postava zvládne vyrobit. |
| Vzácnost | Běžná / Neobvyklá / neuvedeno. |
| Moje perky | Nastavíš stupně perků své postavy. Přepínač „Jen to, co splňuji“ pak schová všechno ostatní a u zbytku se červeně označí, co chybí. |
| Účinky | Vyfiltruje modifikace, které mění poškození, rychlost střelby, dostřel nebo munici — nebo přidávají konkrétní vlastnost (Přesná, Tichá, Zákeřná, …). |

**Sestava.** Dole je plánovač celé zbraně: do každého slotu jde osadit jedna
modifikace (tlačítkem `+` u řádku) a lišta průběžně počítá cenu, váhu, součet
poškození, rychlost střelby, dostřel, nejvyšší potřebnou složitost, výsledné
vlastnosti i nejvyšší stupeň každého perku. Sestava se ukládá do prohlížeče a
tlačítko **Odkaz** zkopíruje URL, kterou můžeš poslat spoluhráči — otevře se mu
stejná sestava.

Světlý i tmavý motiv (tlačítko **Motiv**), ovládání z klávesnice a tisková
podoba bez filtrů a doku, když si chceš katalog vytisknout na stůl.

## Spuštění

```
# stačí otevřít
xdg-open index.html          # Linux
open index.html              # macOS
start index.html             # Windows
```

Nebo jeden soubor `dist/modifikace-zbrani.html`, který obsahuje úplně všechno
včetně dat a písem.

## Přidání dalšího typu zbraní

Datový soubor se generuje z Excelu, ručně se needituje.

1. Doplň řádky do `data/zdroj/modifikace_lehkych_zbrani.xlsx` (nebo přidej do
   `data/zdroj/` další `.xlsx` se stejným záhlavím — sloučí se dohromady).
   Ve sloupci **Typ zbraně** uveď např. `Těžké zbraně`; jakmile budou typy dva a
   víc, objeví se v aplikaci filtr typu zbraně sám.
2. ```
   pip install openpyxl
   python3 tools/xlsx_to_json.py
   python3 tools/build_single_file.py   # jen když chceš i jednosouborovou verzi
   ```

Očekávané záhlaví listu `Modifikace` (pořadí sloupců je jedno, skript si je
najde sám): *Typ zbraně, Kategorie, Modifikace, Úprava názvu, Účinky, Váha,
Cena, Perky, Zdroj, Složitost, Dovednost, Vzácnost.*

Nové formulace účinků se rozpoznají automaticky, pokud odpovídají vzorům v
`assets/app.js` (`VZORY`) — `+2 ◈ k poškození`, `+1 k rychlosti střelby`,
`dostřel delší o 1 stupeň`, `změna poškození na 7 ◈`, `změna munice na …`,
`+ Vlastnost` / `− Vlastnost`. Co se nerozpozná, zobrazí se jako doslovný text,
takže se nikdy nic neztratí — jen to nepůjde filtrovat.

## Struktura

```
index.html                 stránka
assets/styles.css          vzhled (světlý i tmavý motiv, tisk)
assets/app.js              filtrování, rozbor účinků, plánovač sestavy
assets/fonts.css           vložená písma (generováno)
data/modifikace.js         data pro aplikaci (generováno)
data/modifikace.json       stejná data pro další nástroje (generováno)
data/zdroj/*.xlsx          zdrojová tabulka — jediné místo, kde se edituje
tools/xlsx_to_json.py      převod tabulky na data
tools/make_fonts.py        vložení písem do CSS
tools/build_single_file.py sloučení do jednoho HTML
dist/                      jednosouborové verze (generováno)
```

## Poznámky k datům

Data jsou doslovný přepis tabulky včetně pomlček a znamének; aplikace nic
nedopočítává ani nedomýšlí. Z toho plyne pár míst, která stojí za pozornost:

- **Krytá**, **Nabíjecí cívka kondenzátoru** a **Plné kondenzátory** nemají
  vyplněnou složitost, dovednost ani vzácnost — v původní tabulce chybí. V
  aplikaci se u nich zobrazí `—` a posuvník složitosti je neschovává.
- U **Kryté** je ve sloupci Perky vedle `Pošuk do zbraní 3` uvedené i
  `Opravování`; přepis to zachovává, proto se `Opravování` chová jako perk.
- List *Legenda* ve zdrojovém sešitu zmiňuje rozpor u **Velkého zásobníku**
  (původní foto uvádí Pošuk do zbraní 2, novější 1). Ponechána je původní
  hodnota.

Písma jsou DejaVu Sans a DejaVu Sans Mono (licence Bitstream Vera), vložená jako
podmnožina přímo v CSS — nikam se nic nestahuje.
