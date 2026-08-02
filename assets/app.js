/* ==========================================================================
   Modifikace zbraní — Fallout 2d20
   Data přicházejí z data/modifikace.js jako window.FALLOUT_DATA.
   Bez frameworku a bez sestavovacího kroku: stačí otevřít index.html.
   ========================================================================== */

(function () {
  "use strict";

  var DATA = window.FALLOUT_DATA || { meta: {}, modifikace: [] };
  var MODY = DATA.modifikace || [];

  var ULOZISTE = {
    motiv: "fm.motiv",
    perky: "fm.perky",
    sestava: "fm.sestava",
  };

  var VZACNOST_PORADI = { Běžná: 1, Neobvyklá: 2, Vzácná: 3, Legendární: 4 };

  /* ----------------------------------------------------------- pomůcky */

  function el(id) {
    return document.getElementById(id);
  }

  function bezDiakritiky(text) {
    return String(text)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function slug(text) {
    return bezDiakritiky(text || "neuvedeno").replace(/[^a-z0-9]+/g, "-");
  }

  function cti(klic, vychozi) {
    try {
      var syrove = localStorage.getItem(klic);
      return syrove ? JSON.parse(syrove) : vychozi;
    } catch (chyba) {
      return vychozi;
    }
  }

  function zapis(klic, hodnota) {
    try {
      localStorage.setItem(klic, JSON.stringify(hodnota));
    } catch (chyba) {
      /* soukromý režim — aplikace funguje dál, jen si nic nepamatuje */
    }
  }

  /** Číslo se znaménkem: 2 → "+2", −1 → "−1" (typografický minus). */
  function seZnamenkem(cislo, desetinna) {
    var text = Math.abs(cislo).toFixed(desetinna || 0).replace(".", ",");
    return (cislo < 0 ? "−" : "+") + text;
  }

  /* ------------------------------------------------------ rozbor účinků */

  var VZORY = [
    {
      druh: "poskozeniNa",
      re: /^změna poškození na\s*(\d+(?:[.,]\d+)?)\s*◈$/i,
      zpracuj: function (n) {
        return { hodnota: cislo(n[1]) };
      },
    },
    {
      druh: "munice",
      re: /^změna munice na\s+(.+)$/i,
      zpracuj: function (n) {
        return { text: n[1] };
      },
    },
    {
      druh: "poskozeni",
      re: /^([+−-])\s*(\d+(?:[.,]\d+)?)\s*◈\s*k\s+poškození$/i,
      zpracuj: function (n) {
        return { delta: znamenko(n[1]) * cislo(n[2]) };
      },
    },
    {
      druh: "rychlost",
      re: /^([+−-])\s*(\d+(?:[.,]\d+)?)\s*k\s+rychlosti\s+střelby$/i,
      zpracuj: function (n) {
        return { delta: znamenko(n[1]) * cislo(n[2]) };
      },
    },
    {
      druh: "dostrel",
      re: /^dostřel\s+(delší|kratší)\s+o\s+(\d+)\s+stup/i,
      zpracuj: function (n) {
        return { delta: (/delší/i.test(n[1]) ? 1 : -1) * cislo(n[2]) };
      },
    },
    {
      druh: "kvalita",
      re: /^([+−-])\s*(.+?)(?:\s+(\d+))?$/,
      zpracuj: function (n) {
        return {
          delta: znamenko(n[1]),
          nazev: n[2].trim(),
          stupen: n[3] ? parseInt(n[3], 10) : null,
        };
      },
    },
  ];

  function znamenko(znak) {
    return znak === "+" ? 1 : -1;
  }

  function cislo(text) {
    return parseFloat(String(text).replace(",", "."));
  }

  function rozeberUcinky(text) {
    if (!text) return [];
    return text
      .split(/,\s*/)
      .map(function (cast) {
        return tokenizuj(cast.trim());
      })
      .filter(Boolean);
  }

  function tokenizuj(cast) {
    if (!cast) return null;
    for (var i = 0; i < VZORY.length; i += 1) {
      var nalez = cast.match(VZORY[i].re);
      if (nalez) {
        var token = VZORY[i].zpracuj(nalez);
        token.druh = VZORY[i].druh;
        token.syrove = cast;
        return token;
      }
    }
    return { druh: "text", text: cast, syrove: cast };
  }

  /** Zařazení tokenu do barevné sémantiky. */
  function tridaUcinku(token) {
    switch (token.druh) {
      case "poskozeni":
      case "rychlost":
      case "dostrel":
        return token.delta >= 0 ? "bonus" : "penalta";
      case "poskozeniNa":
      case "munice":
        return "zmena";
      case "kvalita":
        return token.delta > 0 ? "pridava" : "odebira";
      default:
        return "text";
    }
  }

  /* --------------------------------------------- příprava dat pro aplikaci */

  var VLASTNOSTI = [
    { klic: "poskozeni", popis: "Poškození" },
    { klic: "rychlost", popis: "Rychlost střelby" },
    { klic: "dostrel", popis: "Dostřel" },
    { klic: "munice", popis: "Munice" },
    { klic: "poskozeniNa", popis: "Přepis poškození" },
  ];

  MODY.forEach(function (mod) {
    mod.tokeny = rozeberUcinky(mod.ucinky);
    mod.kvality = mod.tokeny
      .filter(function (t) {
        return t.druh === "kvalita" && t.delta > 0;
      })
      .map(function (t) {
        return t.nazev;
      });
    mod.druhy = mod.tokeny.map(function (t) {
      return t.druh;
    });
    mod.hledani = bezDiakritiky(
      [
        mod.nazev,
        mod.upravaNazvu,
        mod.ucinky,
        mod.perky,
        mod.kategorie,
        mod.typ,
        mod.vzacnost,
        mod.dovednost,
      ]
        .filter(Boolean)
        .join(" ")
    );
  });

  var KATEGORIE = jedinecne(MODY, "kategorie");
  var TYPY = jedinecne(MODY, "typ");
  var VZACNOSTI = jedinecne(MODY, "vzacnost");
  var KVALITY = seraditCesky(
    Object.keys(
      MODY.reduce(function (mapa, mod) {
        mod.kvality.forEach(function (k) {
          mapa[k] = true;
        });
        return mapa;
      }, {})
    )
  );

  var MAX_SLOZITOST = MODY.reduce(function (max, mod) {
    return Math.max(max, mod.slozitost || 0);
  }, 1);

  /** Perky napříč daty: název → nejvyšší stupeň, který se v tabulce objeví. */
  var PERKY = (function () {
    var mapa = {};
    MODY.forEach(function (mod) {
      (mod.perkySeznam || []).forEach(function (perk) {
        var stupen = perk.stupen || 1;
        mapa[perk.nazev] = Math.max(mapa[perk.nazev] || 0, stupen);
      });
    });
    return seraditCesky(Object.keys(mapa)).map(function (nazev) {
      return { nazev: nazev, max: mapa[nazev] };
    });
  })();

  function jedinecne(pole, klic) {
    var videne = [];
    pole.forEach(function (polozka) {
      var hodnota = polozka[klic] || null;
      if (videne.indexOf(hodnota) === -1) videne.push(hodnota);
    });
    return videne;
  }

  function seraditCesky(pole) {
    return pole.slice().sort(function (a, b) {
      return String(a).localeCompare(String(b), "cs");
    });
  }

  /* ------------------------------------------------------------- stav */

  var stav = {
    hledani: "",
    kategorie: [],
    typy: [],
    vzacnosti: [],
    vlastnosti: [],
    kvality: [],
    slozitost: MAX_SLOZITOST,
    perky: cti(ULOZISTE.perky, {}),
    jenDostupne: false,
    razeni: "kategorie",
    sestava: {},
  };

  PERKY.forEach(function (perk) {
    if (typeof stav.perky[perk.nazev] !== "number") stav.perky[perk.nazev] = 0;
  });

  /* -------------------------------------------------------- filtrování */

  function perkySplneny(mod) {
    return (mod.perkySeznam || []).every(function (perk) {
      return (stav.perky[perk.nazev] || 0) >= (perk.stupen || 1);
    });
  }

  function projde(mod) {
    if (stav.typy.length && stav.typy.indexOf(mod.typ) === -1) return false;
    if (stav.kategorie.length && stav.kategorie.indexOf(mod.kategorie) === -1) return false;
    if (stav.vzacnosti.length && stav.vzacnosti.indexOf(mod.vzacnost) === -1) return false;

    // Modifikace bez uvedené složitosti se posuvníkem neschovávají.
    if (mod.slozitost !== null && mod.slozitost > stav.slozitost) return false;

    if (stav.jenDostupne && !perkySplneny(mod)) return false;

    if (
      stav.vlastnosti.length &&
      !stav.vlastnosti.every(function (klic) {
        return mod.druhy.indexOf(klic) !== -1;
      })
    ) {
      return false;
    }

    if (
      stav.kvality.length &&
      !stav.kvality.every(function (nazev) {
        return mod.kvality.indexOf(nazev) !== -1;
      })
    ) {
      return false;
    }

    if (stav.hledani && mod.hledani.indexOf(stav.hledani) === -1) return false;

    return true;
  }

  function serad(seznam) {
    var kopie = seznam.slice();
    var podleNazvu = function (a, b) {
      return a.nazev.localeCompare(b.nazev, "cs");
    };
    var cislem = function (klic, smer) {
      return function (a, b) {
        var x = a[klic];
        var y = b[klic];
        if (x === null && y === null) return podleNazvu(a, b);
        if (x === null) return 1; // prázdné hodnoty vždy na konec
        if (y === null) return -1;
        return x === y ? podleNazvu(a, b) : (x - y) * smer;
      };
    };

    switch (stav.razeni) {
      case "nazev":
        return kopie.sort(podleNazvu);
      case "cena-vzestupne":
        return kopie.sort(cislem("cenaCislo", 1));
      case "cena-sestupne":
        return kopie.sort(cislem("cenaCislo", -1));
      case "vaha-vzestupne":
        return kopie.sort(cislem("vahaCislo", 1));
      case "slozitost-vzestupne":
        return kopie.sort(cislem("slozitost", 1));
      case "slozitost-sestupne":
        return kopie.sort(cislem("slozitost", -1));
      default:
        return kopie.sort(function (a, b) {
          var rozdil =
            KATEGORIE.indexOf(a.kategorie) - KATEGORIE.indexOf(b.kategorie);
          return rozdil !== 0 ? rozdil : podleNazvu(a, b);
        });
    }
  }

  /* ------------------------------------------------------ tvorba prvků */

  function vytvor(znacka, trida, text) {
    var uzel = document.createElement(znacka);
    if (trida) uzel.className = trida;
    if (text !== undefined && text !== null) uzel.textContent = text;
    return uzel;
  }

  /** Text se zvýrazněným hledaným výrazem (bez ohledu na diakritiku). */
  function zvyrazneny(text) {
    var kus = document.createDocumentFragment();
    if (!text) return kus;
    if (!stav.hledani) {
      kus.appendChild(document.createTextNode(text));
      return kus;
    }
    var bez = bezDiakritiky(text);
    var od = 0;
    var index = bez.indexOf(stav.hledani);
    while (index !== -1) {
      kus.appendChild(document.createTextNode(text.slice(od, index)));
      var znacka = vytvor("mark", null, text.slice(index, index + stav.hledani.length));
      kus.appendChild(znacka);
      od = index + stav.hledani.length;
      index = bez.indexOf(stav.hledani, od);
    }
    kus.appendChild(document.createTextNode(text.slice(od)));
    return kus;
  }

  /** Text s ikonou kostky poškození vysázenou v akcentu. */
  function sKostkou(text) {
    var kus = document.createDocumentFragment();
    String(text)
      .split("◈")
      .forEach(function (cast, poradi) {
        if (poradi > 0) kus.appendChild(vytvor("span", "kostka", "◈"));
        kus.appendChild(document.createTextNode(cast));
      });
    return kus;
  }

  function zetonPrvek(popisek, pocet, aktivni, priHitu) {
    var tlacitko = vytvor("button", "zeton");
    tlacitko.type = "button";
    tlacitko.setAttribute("aria-pressed", aktivni ? "true" : "false");
    tlacitko.appendChild(document.createTextNode(popisek));
    if (pocet !== null && pocet !== undefined) {
      tlacitko.appendChild(vytvor("span", "zeton-pocet", String(pocet)));
      if (pocet === 0 && !aktivni) tlacitko.classList.add("zeton--prazdny");
    }
    tlacitko.addEventListener("click", priHitu);
    return tlacitko;
  }

  /* -------------------------------------------------------- účinky */

  function ucinekPrvek(token) {
    var trida = tridaUcinku(token);
    var chip = vytvor("span", "ucinek ucinek--" + trida);

    function hodnota(text) {
      var uzel = vytvor("span", "ucinek-hodnota");
      uzel.appendChild(sKostkou(text));
      chip.appendChild(uzel);
    }

    function nazev(text) {
      var uzel = vytvor("span", "ucinek-nazev");
      uzel.appendChild(zvyrazneny(text));
      chip.appendChild(uzel);
    }

    switch (token.druh) {
      case "poskozeni":
        hodnota(seZnamenkem(token.delta) + " ◈");
        nazev("poškození");
        break;
      case "poskozeniNa":
        hodnota("= " + token.hodnota + " ◈");
        nazev("poškození");
        break;
      case "rychlost":
        hodnota(seZnamenkem(token.delta));
        nazev("rychlost střelby");
        break;
      case "dostrel":
        hodnota(seZnamenkem(token.delta));
        nazev("stupeň dostřelu");
        break;
      case "munice":
        hodnota("→");
        nazev(token.text);
        break;
      case "kvalita":
        hodnota(token.delta > 0 ? "+" : "−");
        nazev(token.nazev + (token.stupen ? " " + token.stupen : ""));
        break;
      default:
        chip.appendChild(zvyrazneny(token.text));
    }
    return chip;
  }

  function slozitostPrvek(stupen) {
    var obal = vytvor("div", "slozitost");
    if (stupen <= 2) obal.classList.add("slozitost--nizka");
    else if (stupen >= 5) obal.classList.add("slozitost--vysoka");
    for (var i = 1; i <= MAX_SLOZITOST; i += 1) {
      var sloupec = vytvor("i");
      sloupec.style.height = Math.round((i / MAX_SLOZITOST) * 13) + "px";
      if (i <= stupen) sloupec.classList.add("plny");
      obal.appendChild(sloupec);
    }
    return obal;
  }

  function dataBlok(hodnota, popis, tlumene) {
    var blok = vytvor("div", "data-blok");
    var cisloUzel = vytvor("div", "data-cislo" + (tlumene ? " data-cislo--tlumene" : ""));
    cisloUzel.appendChild(document.createTextNode(hodnota));
    blok.appendChild(cisloUzel);
    blok.appendChild(vytvor("div", "data-popis", popis));
    return blok;
  }

  /* ---------------------------------------------------------- karta modu */

  function perkyAktivni() {
    return (
      stav.jenDostupne ||
      PERKY.some(function (perk) {
        return (stav.perky[perk.nazev] || 0) > 0;
      })
    );
  }

  function kartaPrvek(mod) {
    var polozka = vytvor("li", "karta");
    if (stav.sestava[mod.kategorie] === mod.id) polozka.classList.add("karta--vybrana");

    var hlava = vytvor("div", "karta-hlava");
    var nazev = vytvor("span", "karta-nazev");
    nazev.appendChild(zvyrazneny(mod.nazev));
    hlava.appendChild(nazev);

    if (mod.upravaNazvu && mod.upravaNazvu !== mod.nazev) {
      var prejmenovani = vytvor("span", "karta-prejmenovani");
      prejmenovani.appendChild(zvyrazneny(mod.upravaNazvu));
      hlava.appendChild(prejmenovani);
    }

    var vzacnost = vytvor("span", "odznak odznak--vzacnost");
    vzacnost.appendChild(vytvor("span", "tecka tecka--" + slug(mod.vzacnost)));
    vzacnost.appendChild(document.createTextNode(mod.vzacnost || "neuvedeno"));
    hlava.appendChild(vzacnost);
    polozka.appendChild(hlava);

    var telo = vytvor("div", "karta-telo");
    if (mod.tokeny.length) {
      mod.tokeny.forEach(function (token) {
        telo.appendChild(ucinekPrvek(token));
      });
    } else {
      telo.appendChild(vytvor("span", "ucinek ucinek--text", "bez uvedeného účinku"));
    }

    var ukazatPerky = perkyAktivni();
    (mod.perkySeznam || []).forEach(function (perk) {
      var chybi = ukazatPerky && (stav.perky[perk.nazev] || 0) < (perk.stupen || 1);
      var odznak = vytvor("span", "odznak odznak--perk" + (chybi ? " odznak--perk-chybi" : ""));
      odznak.appendChild(zvyrazneny(perk.popis));
      odznak.title = chybi ? "Na tuhle úpravu zatím nemáš perk" : "Požadovaný perk";
      telo.appendChild(odznak);
    });
    polozka.appendChild(telo);

    var rail = vytvor("div", "karta-rail");
    rail.appendChild(
      dataBlok(mod.cena || "—", "uzávěry", !mod.cena)
    );
    rail.appendChild(dataBlok(mod.vaha || "—", "váha", !mod.vaha));

    var slozitostBlok = vytvor("div", "data-blok");
    if (mod.slozitost === null) {
      slozitostBlok.appendChild(vytvor("div", "data-cislo data-cislo--tlumene", "—"));
    } else {
      var radek = vytvor("div", "data-cislo");
      radek.style.display = "flex";
      radek.style.alignItems = "center";
      radek.style.gap = "5px";
      radek.appendChild(slozitostPrvek(mod.slozitost));
      radek.appendChild(document.createTextNode(String(mod.slozitost)));
      slozitostBlok.appendChild(radek);
    }
    slozitostBlok.appendChild(vytvor("div", "data-popis", "složitost"));
    rail.appendChild(slozitostBlok);

    var vybrana = stav.sestava[mod.kategorie] === mod.id;
    var pridat = vytvor("button", "pridat");
    pridat.type = "button";
    pridat.textContent = vybrana ? "✓" : "+";
    pridat.setAttribute("aria-pressed", vybrana ? "true" : "false");
    pridat.title = vybrana
      ? "Odebrat ze sestavy"
      : "Osadit do slotu " + mod.kategorie.toLowerCase();
    pridat.setAttribute(
      "aria-label",
      (vybrana ? "Odebrat ze sestavy: " : "Přidat do sestavy: ") + mod.nazev
    );
    pridat.addEventListener("click", function () {
      prepniSestavu(mod);
    });
    rail.appendChild(pridat);
    polozka.appendChild(rail);

    return polozka;
  }

  /* ------------------------------------------------------- vykreslení */

  function vykresliVysledky() {
    var nadoba = el("vysledky");
    nadoba.textContent = "";

    var nalezene = serad(MODY.filter(projde));

    el("pocitadlo").textContent = "";
    el("pocitadlo").appendChild(
      document.createTextNode(nalezene.length + " ")
    );
    var zbytek = vytvor("em", null, "z " + MODY.length + " modifikací");
    el("pocitadlo").appendChild(zbytek);

    if (!nalezene.length) {
      var prazdno = vytvor("div", "prazdno");
      prazdno.appendChild(vytvor("div", "prazdno-nadpis", "Nic nesedí"));
      prazdno.appendChild(
        vytvor(
          "p",
          null,
          "Na tuhle kombinaci filtrů katalog nic nemá. Zkus povolit vyšší složitost nebo zrušit část filtrů."
        )
      );
      var tlacitko = vytvor("button", "tlacitko tlacitko--hlavni", "Zrušit filtry");
      tlacitko.type = "button";
      tlacitko.addEventListener("click", zrusFiltry);
      prazdno.appendChild(tlacitko);
      nadoba.appendChild(prazdno);
      return;
    }

    if (stav.razeni === "kategorie") {
      KATEGORIE.forEach(function (kategorie) {
        var ve = nalezene.filter(function (mod) {
          return mod.kategorie === kategorie;
        });
        if (!ve.length) return;

        var skupina = vytvor("section", "skupina");
        var hlava = vytvor("div", "skupina-hlava");
        hlava.appendChild(vytvor("h2", "skupina-nazev", kategorie));
        hlava.appendChild(vytvor("span", "skupina-pocet", String(ve.length)));
        skupina.appendChild(hlava);

        var seznam = vytvor("ul", "seznam");
        ve.forEach(function (mod) {
          seznam.appendChild(kartaPrvek(mod));
        });
        skupina.appendChild(seznam);
        nadoba.appendChild(skupina);
      });
    } else {
      var seznam2 = vytvor("ul", "seznam");
      seznam2.style.marginTop = "12px";
      nalezene.forEach(function (mod) {
        seznam2.appendChild(kartaPrvek(mod));
      });
      nadoba.appendChild(seznam2);
    }
  }

  /* ----------------------------------------------------------- filtry */

  function prepniVSeznamu(seznam, hodnota) {
    var index = seznam.indexOf(hodnota);
    if (index === -1) seznam.push(hodnota);
    else seznam.splice(index, 1);
  }

  /** Počet výsledků, kdyby byl zapnutý ještě tenhle žeton — pro čísla u chipů. */
  function pocetPro(klic, hodnota) {
    var puvodni = stav[klic];
    stav[klic] = [hodnota];
    var pocet = MODY.filter(projde).length;
    stav[klic] = puvodni;
    return pocet;
  }

  function vykresliFiltry() {
    var typy = el("filtr-typy");
    typy.textContent = "";
    if (TYPY.length > 1) {
      el("blok-typy").hidden = false;
      TYPY.forEach(function (typ) {
        typy.appendChild(
          zetonPrvek(typ, pocetPro("typy", typ), stav.typy.indexOf(typ) !== -1, function () {
            prepniVSeznamu(stav.typy, typ);
            prekresli();
          })
        );
      });
    }

    var kategorie = el("filtr-kategorie");
    kategorie.textContent = "";
    KATEGORIE.forEach(function (nazev) {
      kategorie.appendChild(
        zetonPrvek(
          nazev,
          pocetPro("kategorie", nazev),
          stav.kategorie.indexOf(nazev) !== -1,
          function () {
            prepniVSeznamu(stav.kategorie, nazev);
            prekresli();
          }
        )
      );
    });

    var vzacnost = el("filtr-vzacnost");
    vzacnost.textContent = "";
    VZACNOSTI.slice()
      .sort(function (a, b) {
        return (VZACNOST_PORADI[a] || 99) - (VZACNOST_PORADI[b] || 99);
      })
      .forEach(function (hodnota) {
        vzacnost.appendChild(
          zetonPrvek(
            hodnota || "neuvedeno",
            pocetPro("vzacnosti", hodnota),
            stav.vzacnosti.indexOf(hodnota) !== -1,
            function () {
              prepniVSeznamu(stav.vzacnosti, hodnota);
              prekresli();
            }
          )
        );
      });

    var vlastnosti = el("filtr-vlastnosti");
    vlastnosti.textContent = "";
    VLASTNOSTI.forEach(function (polozka) {
      var pocet = MODY.filter(function (mod) {
        return mod.druhy.indexOf(polozka.klic) !== -1;
      }).length;
      if (!pocet) return;
      vlastnosti.appendChild(
        zetonPrvek(
          polozka.popis,
          pocet,
          stav.vlastnosti.indexOf(polozka.klic) !== -1,
          function () {
            prepniVSeznamu(stav.vlastnosti, polozka.klic);
            prekresli();
          }
        )
      );
    });

    var kvality = el("filtr-kvality");
    kvality.textContent = "";
    KVALITY.forEach(function (nazev) {
      var pocet = MODY.filter(function (mod) {
        return mod.kvality.indexOf(nazev) !== -1;
      }).length;
      kvality.appendChild(
        zetonPrvek(nazev, pocet, stav.kvality.indexOf(nazev) !== -1, function () {
          prepniVSeznamu(stav.kvality, nazev);
          prekresli();
        })
      );
    });
  }

  function vykresliPerky() {
    var nadoba = el("filtr-perky");
    nadoba.textContent = "";
    PERKY.forEach(function (perk) {
      var radek = vytvor("div", "perk-radek");
      radek.appendChild(vytvor("span", "perk-nazev", perk.nazev));

      var stupnovac = vytvor("div", "stupnovac");
      var dolu = vytvor("button", null, "−");
      var hodnota = vytvor("span", "stupnovac-hodnota", String(stav.perky[perk.nazev] || 0));
      var nahoru = vytvor("button", null, "+");

      dolu.type = "button";
      nahoru.type = "button";
      dolu.setAttribute("aria-label", "Snížit stupeň: " + perk.nazev);
      nahoru.setAttribute("aria-label", "Zvýšit stupeň: " + perk.nazev);
      dolu.disabled = (stav.perky[perk.nazev] || 0) <= 0;
      nahoru.disabled = (stav.perky[perk.nazev] || 0) >= perk.max;

      dolu.addEventListener("click", function () {
        stav.perky[perk.nazev] = Math.max(0, (stav.perky[perk.nazev] || 0) - 1);
        zapis(ULOZISTE.perky, stav.perky);
        prekresli();
      });
      nahoru.addEventListener("click", function () {
        stav.perky[perk.nazev] = Math.min(perk.max, (stav.perky[perk.nazev] || 0) + 1);
        zapis(ULOZISTE.perky, stav.perky);
        prekresli();
      });

      stupnovac.appendChild(dolu);
      stupnovac.appendChild(hodnota);
      stupnovac.appendChild(nahoru);
      radek.appendChild(stupnovac);
      nadoba.appendChild(radek);
    });
  }

  /* ---------------------------------------------------------- sestava */

  function prepniSestavu(mod) {
    if (stav.sestava[mod.kategorie] === mod.id) delete stav.sestava[mod.kategorie];
    else stav.sestava[mod.kategorie] = mod.id;
    ulozSestavu();
    prekresli();
  }

  function modPodleId(id) {
    for (var i = 0; i < MODY.length; i += 1) {
      if (MODY[i].id === id) return MODY[i];
    }
    return null;
  }

  function vybraneMody() {
    return KATEGORIE.map(function (kategorie) {
      return stav.sestava[kategorie] ? modPodleId(stav.sestava[kategorie]) : null;
    }).filter(Boolean);
  }

  function souctySestavy() {
    var soucty = {
      pocet: 0,
      cena: 0,
      vaha: 0,
      poskozeni: 0,
      poskozeniNa: null,
      rychlost: 0,
      dostrel: 0,
      slozitost: 0,
      kvality: {},
      perky: {},
      munice: null,
    };

    vybraneMody().forEach(function (mod) {
      soucty.pocet += 1;
      soucty.cena += mod.cenaCislo || 0;
      soucty.vaha += mod.vahaCislo || 0;
      if (mod.slozitost) soucty.slozitost = Math.max(soucty.slozitost, mod.slozitost);

      (mod.perkySeznam || []).forEach(function (perk) {
        var stupen = perk.stupen || 1;
        soucty.perky[perk.nazev] = Math.max(soucty.perky[perk.nazev] || 0, stupen);
      });

      mod.tokeny.forEach(function (token) {
        if (token.druh === "poskozeni") soucty.poskozeni += token.delta;
        else if (token.druh === "rychlost") soucty.rychlost += token.delta;
        else if (token.druh === "dostrel") soucty.dostrel += token.delta;
        else if (token.druh === "poskozeniNa") soucty.poskozeniNa = token.hodnota;
        else if (token.druh === "munice") soucty.munice = token.text;
        else if (token.druh === "kvalita") {
          var zaznam = soucty.kvality[token.nazev] || { delta: 0, stupen: null };
          zaznam.delta += token.delta;
          if (token.stupen) zaznam.stupen = Math.max(zaznam.stupen || 0, token.stupen);
          soucty.kvality[token.nazev] = zaznam;
        }
      });
    });

    return soucty;
  }

  function souhrnPolozka(hodnota, popis, trida) {
    var polozka = vytvor("div", "souhrn-polozka");
    polozka.appendChild(vytvor("div", "souhrn-hodnota" + (trida ? " " + trida : ""), hodnota));
    polozka.appendChild(vytvor("div", "souhrn-popis", popis));
    return polozka;
  }

  function barvaPodleZnamenka(cislo) {
    if (cislo > 0) return "souhrn-hodnota--bonus";
    if (cislo < 0) return "souhrn-hodnota--penalta";
    return "";
  }

  function vykresliSestavu() {
    var soucty = souctySestavy();

    var souhrn = el("dok-souhrn");
    souhrn.textContent = "";
    souhrn.appendChild(
      souhrnPolozka(soucty.pocet + "/" + KATEGORIE.length, "dílů", "")
    );
    souhrn.appendChild(souhrnPolozka(soucty.cena ? "+" + soucty.cena : "0", "uzávěry", ""));
    souhrn.appendChild(
      souhrnPolozka(
        soucty.vaha ? seZnamenkem(soucty.vaha, soucty.vaha % 1 ? 1 : 0) : "0",
        "váha",
        ""
      )
    );
    souhrn.appendChild(
      souhrnPolozka(
        (soucty.poskozeniNa !== null ? "=" + soucty.poskozeniNa + " " : "") +
          (soucty.poskozeni ? seZnamenkem(soucty.poskozeni) : soucty.poskozeniNa !== null ? "" : "0"),
        "poškození ◈",
        barvaPodleZnamenka(soucty.poskozeni)
      )
    );
    souhrn.appendChild(
      souhrnPolozka(
        soucty.rychlost ? seZnamenkem(soucty.rychlost) : "0",
        "rychlost",
        barvaPodleZnamenka(soucty.rychlost)
      )
    );
    souhrn.appendChild(
      souhrnPolozka(
        soucty.dostrel ? seZnamenkem(soucty.dostrel) : "0",
        "dostřel",
        barvaPodleZnamenka(soucty.dostrel)
      )
    );
    souhrn.appendChild(
      souhrnPolozka(soucty.slozitost ? String(soucty.slozitost) : "—", "max. složitost", "")
    );

    var sloty = el("dok-sloty");
    sloty.textContent = "";
    KATEGORIE.forEach(function (kategorie) {
      var mod = stav.sestava[kategorie] ? modPodleId(stav.sestava[kategorie]) : null;
      var slot = vytvor("div", "slot" + (mod ? "" : " slot--prazdny"));

      var text = vytvor("div", "slot-text");
      text.appendChild(vytvor("div", "stitek", kategorie));
      if (mod) {
        text.appendChild(vytvor("div", "slot-nazev", mod.upravaNazvu || mod.nazev));
      } else {
        text.appendChild(vytvor("div", "slot-prazdny-text", "neosazeno"));
      }
      slot.appendChild(text);

      if (mod) {
        var odebrat = vytvor("button", "slot-odebrat", "✕");
        odebrat.type = "button";
        odebrat.setAttribute("aria-label", "Odebrat " + mod.nazev + " ze slotu " + kategorie);
        odebrat.addEventListener("click", function () {
          delete stav.sestava[kategorie];
          ulozSestavu();
          prekresli();
        });
        slot.appendChild(odebrat);
      }
      sloty.appendChild(slot);
    });

    var detail = el("dok-detail");
    detail.textContent = "";

    var kvalityBlok = vytvor("div", "detail-blok");
    kvalityBlok.appendChild(vytvor("span", "stitek", "Výsledné vlastnosti"));
    var kvalitySeznam = vytvor("div", "detail-seznam");
    var nazvyKvalit = seraditCesky(Object.keys(soucty.kvality)).filter(function (nazev) {
      return soucty.kvality[nazev].delta !== 0;
    });
    if (nazvyKvalit.length) {
      nazvyKvalit.forEach(function (nazev) {
        var zaznam = soucty.kvality[nazev];
        var pridano = zaznam.delta > 0;
        var chip = vytvor("span", "ucinek ucinek--" + (pridano ? "pridava" : "odebira"));
        chip.appendChild(vytvor("span", "ucinek-hodnota", pridano ? "+" : "−"));
        chip.appendChild(
          vytvor("span", "ucinek-nazev", nazev + (zaznam.stupen ? " " + zaznam.stupen : ""))
        );
        kvalitySeznam.appendChild(chip);
      });
    } else {
      kvalitySeznam.appendChild(vytvor("span", "detail-prazdno", "žádné změny vlastností"));
    }
    kvalityBlok.appendChild(kvalitySeznam);
    detail.appendChild(kvalityBlok);

    var perkyBlok = vytvor("div", "detail-blok");
    perkyBlok.appendChild(vytvor("span", "stitek", "Potřebné perky"));
    var perkySeznam = vytvor("div", "detail-seznam");
    var nazvyPerku = seraditCesky(Object.keys(soucty.perky));
    if (nazvyPerku.length) {
      nazvyPerku.forEach(function (nazev) {
        var potreba = soucty.perky[nazev];
        var chybi = (stav.perky[nazev] || 0) < potreba;
        var odznak = vytvor(
          "span",
          "odznak odznak--perk" + (chybi && perkyAktivni() ? " odznak--perk-chybi" : ""),
          nazev + " " + potreba
        );
        perkySeznam.appendChild(odznak);
      });
    } else {
      perkySeznam.appendChild(vytvor("span", "detail-prazdno", "bez nároků na perky"));
    }
    perkyBlok.appendChild(perkySeznam);
    detail.appendChild(perkyBlok);

    if (soucty.munice) {
      var municeBlok = vytvor("div", "detail-blok");
      municeBlok.appendChild(vytvor("span", "stitek", "Munice"));
      var municeSeznam = vytvor("div", "detail-seznam");
      municeSeznam.appendChild(vytvor("span", "ucinek ucinek--zmena", soucty.munice));
      municeBlok.appendChild(municeSeznam);
      detail.appendChild(municeBlok);
    }
  }

  /* -------------------------------------------------- adresa a paměť */

  function ulozSestavu() {
    zapis(ULOZISTE.sestava, stav.sestava);
    var idcka = vybraneMody().map(function (mod) {
      return mod.id;
    });
    var hash = idcka.length ? "#s=" + idcka.join(",") : "";
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search + hash);
    }
  }

  function nactiSestavu() {
    var zAdresy = (window.location.hash.match(/s=([\d,]+)/) || [])[1];
    var idcka = zAdresy
      ? zAdresy.split(",")
      : Object.keys(cti(ULOZISTE.sestava, {})).map(function (kategorie) {
          return cti(ULOZISTE.sestava, {})[kategorie];
        });

    idcka.forEach(function (id) {
      var mod = modPodleId(id);
      if (mod) stav.sestava[mod.kategorie] = mod.id;
    });
  }

  /* -------------------------------------------------------- ovládání */

  function zrusFiltry() {
    stav.hledani = "";
    stav.kategorie = [];
    stav.typy = [];
    stav.vzacnosti = [];
    stav.vlastnosti = [];
    stav.kvality = [];
    stav.slozitost = MAX_SLOZITOST;
    stav.jenDostupne = false;
    el("hledani").value = "";
    el("filtr-slozitost").value = MAX_SLOZITOST;
    el("jen-dostupne").checked = false;
    prekresli();
  }

  function prekresli() {
    el("slozitost-hodnota").textContent =
      stav.slozitost >= MAX_SLOZITOST ? "vše" : String(stav.slozitost);
    el("hledani-smazat").hidden = !stav.hledani;
    el("hledani-zkratka").hidden = !!stav.hledani || document.activeElement === el("hledani");
    vykresliFiltry();
    vykresliPerky();
    vykresliVysledky();
    vykresliSestavu();
    upravOdsazeni();
  }

  function upravOdsazeni() {
    // Odsazení se počítá jen ze zavřené lišty — po rozbalení doku se stránka
    // pod ním nemá poskočit.
    var lista = el("dok").querySelector(".dok-lista");
    document.body.style.setProperty("--odsazeni-doku", lista.offsetHeight + 20 + "px");
  }

  function nastavMotiv(motiv) {
    document.documentElement.setAttribute("data-theme", motiv);
    zapis(ULOZISTE.motiv, motiv);
  }

  function zkopiruj(text, tlacitko) {
    var puvodni = tlacitko.textContent;
    function hotovo(uspech) {
      tlacitko.textContent = uspech ? "Zkopírováno" : "Nešlo zkopírovat";
      setTimeout(function () {
        tlacitko.textContent = puvodni;
      }, 1800);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(
        function () {
          hotovo(true);
        },
        function () {
          hotovo(false);
        }
      );
      return;
    }
    var pole = document.createElement("textarea");
    pole.value = text;
    pole.setAttribute("readonly", "");
    pole.style.position = "fixed";
    pole.style.opacity = "0";
    document.body.appendChild(pole);
    pole.select();
    var uspech = false;
    try {
      uspech = document.execCommand("copy");
    } catch (chyba) {
      uspech = false;
    }
    document.body.removeChild(pole);
    hotovo(uspech);
  }

  function pripojUdalosti() {
    el("hledani").addEventListener("input", function (udalost) {
      stav.hledani = bezDiakritiky(udalost.target.value.trim());
      prekresli();
    });

    el("hledani").addEventListener("focus", function () {
      el("hledani-zkratka").hidden = true;
    });

    el("hledani").addEventListener("blur", function () {
      el("hledani-zkratka").hidden = !!stav.hledani;
    });

    el("hledani-smazat").addEventListener("click", function () {
      el("hledani").value = "";
      stav.hledani = "";
      el("hledani").focus();
      prekresli();
    });

    el("filtr-slozitost").addEventListener("input", function (udalost) {
      stav.slozitost = parseInt(udalost.target.value, 10);
      prekresli();
    });

    el("jen-dostupne").addEventListener("change", function (udalost) {
      stav.jenDostupne = udalost.target.checked;
      prekresli();
    });

    el("razeni").addEventListener("change", function (udalost) {
      stav.razeni = udalost.target.value;
      prekresli();
    });

    el("reset-kategorie").addEventListener("click", function () {
      stav.kategorie = [];
      prekresli();
    });

    el("reset-ucinky").addEventListener("click", function () {
      stav.vlastnosti = [];
      stav.kvality = [];
      prekresli();
    });

    el("reset-perky").addEventListener("click", function () {
      PERKY.forEach(function (perk) {
        stav.perky[perk.nazev] = 0;
      });
      zapis(ULOZISTE.perky, stav.perky);
      prekresli();
    });

    el("reset-vse").addEventListener("click", zrusFiltry);

    el("prepinac-motivu").addEventListener("click", function () {
      var tmavy =
        document.documentElement.getAttribute("data-theme") === "dark" ||
        (!document.documentElement.getAttribute("data-theme") &&
          window.matchMedia("(prefers-color-scheme: dark)").matches);
      nastavMotiv(tmavy ? "light" : "dark");
    });

    el("prepinac-filtru").addEventListener("click", function () {
      var konzole = el("konzole");
      var sbaleno = konzole.getAttribute("data-sbaleno") === "true";
      konzole.setAttribute("data-sbaleno", sbaleno ? "false" : "true");
      this.setAttribute("aria-pressed", sbaleno ? "true" : "false");
      this.textContent = sbaleno ? "Skrýt filtry" : "Filtry";
    });

    el("prepinac-doku").addEventListener("click", function () {
      var dok = el("dok");
      var otevreno = dok.getAttribute("data-otevreno") === "true";
      dok.setAttribute("data-otevreno", otevreno ? "false" : "true");
      this.setAttribute("aria-expanded", otevreno ? "false" : "true");
      upravOdsazeni();
    });

    el("vycistit-sestavu").addEventListener("click", function () {
      stav.sestava = {};
      ulozSestavu();
      prekresli();
    });

    el("sdilet-sestavu").addEventListener("click", function () {
      zkopiruj(window.location.href, this);
    });

    document.addEventListener("keydown", function (udalost) {
      var cil = udalost.target;
      var vePoli = cil && /^(INPUT|TEXTAREA|SELECT)$/.test(cil.tagName);
      if (udalost.key === "/" && !vePoli) {
        udalost.preventDefault();
        el("hledani").focus();
        el("hledani").select();
      } else if (udalost.key === "Escape" && cil === el("hledani")) {
        el("hledani").value = "";
        stav.hledani = "";
        prekresli();
      }
    });

    window.addEventListener("resize", upravOdsazeni);
  }

  /* ------------------------------------------------------------- start */

  function start() {
    var ulozenyMotiv = cti(ULOZISTE.motiv, null);
    if (ulozenyMotiv) document.documentElement.setAttribute("data-theme", ulozenyMotiv);

    var posuvnik = el("filtr-slozitost");
    posuvnik.max = String(MAX_SLOZITOST);
    posuvnik.value = String(MAX_SLOZITOST);

    nactiSestavu();
    pripojUdalosti();
    prekresli();

    var meta = DATA.meta || {};
    el("paticka-zdroj").textContent =
      (meta.pocet || MODY.length) +
      " modifikací · " +
      (meta.typy || []).join(", ") +
      (meta.vygenerovano ? " · přepis z " + meta.vygenerovano : "");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
