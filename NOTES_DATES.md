# NOTES_DATES — every date in the seed, with the filing that confirms it

Rule: a date enters `data/corpus_seed.json` only if it appears in the **Deal dates** table with an accession number. `src/check_seed.py` enforces this, and also checks that every evidence accession is listed in this file.

Convention: a deal that becomes effective at any time on day D counts from D (half-open intervals, `valid_from <= D < valid_to`). Intraday times are noted below where the filing gives them.

**Corpus window:** starts **2013-06-28** (the News Corporation separation, which created both Twenty-First Century Fox and the new News Corp) and ends **2024-12-31** (`CORPUS_END`). Edges that were already in force on 2013-06-28 start on that date; questions before it are outside the dataset.

## Deal dates

| Date | Event | Accession | Filing |
|---|---|---|---|
| 2013-06-28 | News Corporation separation completed at 4:30 p.m. ET; parent renamed Twenty-First Century Fox, Inc.; new News Corp holds the newspapers (incl. Dow Jones). Corpus start. | 0001193125-13-281456 | 21CF 8-K, filed 2013-07-03, Items 1.01/2.01/5.03 |
| 2016-10-22 | AT&T–Time Warner Agreement and Plan of Merger signed (intended, not ownership) | 0001193125-16-744400 | AT&T 8-K, filed 2016-10-24, Item 1.01 |
| 2017-12-13 | Disney–21CF Agreement and Plan of Merger signed (intended, not ownership); Fox Corp distribution announced with it | 0000950157-17-001598 | Disney (old, CIK 1001039) 8-K, filed 2017-12-14, Item 1.01 |
| 2018-06-14 | AT&T completes acquisition of Time Warner at 5:57 p.m. ET; Time Warner becomes a wholly owned subsidiary (Time Warner LLC) | 0001193125-18-194502 | AT&T 8-K, filed 2018-06-15, Item 2.01 |
| 2019-03-19 | 21CF distributes Fox Corporation at ~7:25 a.m. ET; FOX News Channel, FOX Business Network, FOX Broadcasting Company move to Fox Corporation | 0001193125-19-079034 | 21CF 8-K, filed 2019-03-19, Items 2.01/8.01 |
| 2019-03-20 | Disney acquires 21CF at 12:02 a.m. ET; 21CF renamed TFCF Corporation | 0000950157-19-000308 | 21CF 8-K, filed 2019-03-20, Explanatory Note + Item 2.01 |
| 2021-05-17 | Discovery–AT&T (WarnerMedia) Merger Agreement dated (stated in the closing 8-K) | 0001193125-22-103051 | WBD 8-K, filed 2022-04-12, Introductory Note |
| 2022-04-08 | AT&T spins off the WarnerMedia Business, which merges with Discovery; Discovery renamed Warner Bros. Discovery, Inc. | 0001193125-22-103051 | WBD 8-K, filed 2022-04-12, Introductory Note + Item 2.01 |

## Supporting filings (state of ownership, not dates)

| Accession | Filer | Form | Filed | Used for |
|---|---|---|---|---|
| 0001193125-13-338522 | Twenty-First Century Fox, Inc. | 10-K (FY2013) | 2013-08-19 | FOX News/FBN, FX, Twentieth Century Fox Film, National Geographic under 21CF |
| 0001193125-13-373501 | News Corp | 10-K (FY2013) | 2013-09-20 | Dow Jones and The Wall Street Journal under News Corp |
| 0001193125-14-069071 | Time Warner Inc. | 10-K (FY2013) | 2014-02-26 | Turner (CNN, TNT, TBS) and HBO under Time Warner |
| 0001437107-14-000016 | Discovery Communications, Inc. | 10-K (FY2013) | 2014-02-20 | Discovery Channel under Discovery |
| 0001744489-19-000225 | The Walt Disney Company | 10-K (FY2019) | 2019-11-20 | TFCF retained FX, National Geographic, the Fox studios, 30% of Hulu |
| 0001437107-23-000019 | Warner Bros. Discovery, Inc. | 10-K (FY2022) | 2023-02-24 | CNN, HBO, TNT, TBS, Discovery Channel among WBD brands |

## Not in the corpus (after CORPUS_END, or not yet verified)
- Paramount–Skydance (closed Aug 2025) and Paramount (Skydance)–WBD (closed 6 Oct 2026). CNN's owner after 2024 is out of scope.
- Clusters 3 (Viacom/CBS/Paramount) and 4 (Comcast/NBCU/Sky/Hulu): not yet verified.
