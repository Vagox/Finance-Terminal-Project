#!/usr/bin/env python3
"""Collecteur du terminal. Bibliothèque standard uniquement.

Chaque source est isolée : si l'une tombe, on reprend la dernière version
publiée et on le signale dans data/status.json.
"""
import csv, io, json, os, re, sys, time, html
import urllib.request, urllib.parse
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
SITE = os.environ.get("SITE_URL", "")
NOW = datetime.now(timezone.utc)
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36"


def get(url, timeout=25, tries=2):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read().decode("utf-8-sig", "replace")
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(3)


def num(x):
    try:
        v = float(x)
        return v if v == v else None
    except (TypeError, ValueError):
        return None


def previous(name):
    """Dernière version publiée (le dépôt ne stocke pas les données)."""
    if not SITE:
        return None
    try:
        return json.loads(get(SITE + "data/" + name + ".json", timeout=15, tries=1))
    except Exception:
        return None


# ---------------------------------------------------------------- cotations
SYMBOLS = {
    "Indices": [("^GSPC", "S&P 500"), ("^NDX", "Nasdaq 100"), ("^DJI", "Dow Jones"), ("^RUT", "Russell 2000"),
                ("^FCHI", "CAC 40"), ("^GDAXI", "DAX"), ("^FTSE", "FTSE 100"), ("^STOXX50E", "Euro Stoxx 50"),
                ("^N225", "Nikkei 225"), ("^HSI", "Hang Seng"), ("000001.SS", "Shanghai"), ("^KS11", "KOSPI"),
                ("^BSESN", "Sensex"), ("^BVSP", "Bovespa"), ("^VIX", "VIX")],
    "Forex": [("DX-Y.NYB", "Dollar Index"), ("EURUSD=X", "EUR/USD"), ("GBPUSD=X", "GBP/USD"), ("JPY=X", "USD/JPY"),
              ("CHF=X", "USD/CHF"), ("AUDUSD=X", "AUD/USD"), ("CAD=X", "USD/CAD"), ("NZDUSD=X", "NZD/USD"),
              ("EURGBP=X", "EUR/GBP"), ("EURJPY=X", "EUR/JPY"), ("GBPJPY=X", "GBP/JPY"), ("CNY=X", "USD/CNY"),
              ("MXN=X", "USD/MXN"), ("TRY=X", "USD/TRY")],
    "Matières premières": [("GC=F", "Or"), ("SI=F", "Argent"), ("PL=F", "Platine"), ("HG=F", "Cuivre"),
                           ("BZ=F", "Brent"), ("CL=F", "WTI"), ("NG=F", "Gaz naturel US"), ("TTF=F", "Gaz TTF"),
                           ("ZW=F", "Blé"), ("ZC=F", "Maïs"), ("ZS=F", "Soja"), ("KC=F", "Café"), ("CC=F", "Cacao")],
    "Obligations & crédit": [("^TNX", "Taux US 10 ans"), ("^TYX", "Taux US 30 ans"), ("TLT", "Oblig. US 20+ (TLT)"),
                             ("HYG", "High Yield (HYG)"), ("LQD", "Invest. Grade (LQD)")],
    "Secteurs US": [("XLK", "Technologie"), ("XLF", "Finance"), ("XLE", "Énergie"), ("XLV", "Santé"),
                    ("XLI", "Industrie"), ("XLY", "Conso. cyclique"), ("XLP", "Conso. de base"),
                    ("XLU", "Services publics"), ("XLB", "Matériaux"), ("XLRE", "Immobilier"), ("XLC", "Communication")],
}


def parse_yahoo(txt):
    res = json.loads(txt)["chart"]["result"][0]
    ts = res.get("timestamp") or []
    q = res["indicators"]["quote"][0]
    bars = []
    for i, t in enumerate(ts):
        c = q["close"][i]
        if c is None:
            continue
        bars.append((datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d"),
                     q["high"][i] or c, q["low"][i] or c, c))
    return build(bars, res.get("meta", {}).get("regularMarketPrice"))


def build(bars, last=None):
    if len(bars) < 2:
        raise ValueError("série trop courte")
    last = last or bars[-1][3]
    prev = bars[-2][3]
    def perf(n):
        return round((last / bars[-1 - n][3] - 1) * 100, 2) if len(bars) > n else None
    ytd_base = [b[3] for b in bars if b[0] < f"{NOW.year}-01-01"]
    trs = [max(h - l, abs(h - bars[i - 1][3]), abs(l - bars[i - 1][3]))
           for i, (_, h, l, _c) in enumerate(bars) if i > 0][-14:]
    return {
        "last": round(last, 5), "d1": round((last / prev - 1) * 100, 2), "w1": perf(5), "m1": perf(21),
        "ytd": round((last / ytd_base[-1] - 1) * 100, 2) if ytd_base else None,
        "atr": round(sum(trs) / len(trs) / last * 100, 2) if trs else None,
        "hi": round(max(b[1] for b in bars[-252:]), 5), "lo": round(min(b[2] for b in bars[-252:]), 5),
        "dates": [b[0] for b in bars[-130:]], "closes": [round(b[3], 5) for b in bars[-130:]],
    }


FRED_Q = {"^GSPC": "SP500", "^NDX": "NASDAQ100", "^DJI": "DJIA", "^VIX": "VIXCLS", "^N225": "NIKKEI225",
          "BZ=F": "DCOILBRENTEU", "CL=F": "DCOILWTICO", "NG=F": "DHHNGSP", "^TNX": "DGS10", "^TYX": "DGS30",
          "DX-Y.NYB": "DTWEXBGS"}
FX_Q = {"EURUSD=X": ("EUR", 1), "GBPUSD=X": ("GBP", 1), "AUDUSD=X": ("AUD", 1), "NZDUSD=X": ("NZD", 1),
        "JPY=X": ("JPY", 0), "CHF=X": ("CHF", 0), "CAD=X": ("CAD", 0), "CNY=X": ("CNY", 0),
        "MXN=X": ("MXN", 0), "TRY=X": ("TRY", 0)}
CROSS = {"EURGBP=X": ("GBP", "EUR"), "EURJPY=X": ("JPY", "EUR"), "GBPJPY=X": ("JPY", "GBP")}


def bars_from_fred(sid):
    start = (NOW - timedelta(days=760)).strftime("%Y-%m-%d")
    rd = csv.reader(io.StringIO(get("https://fred.stlouisfed.org/graph/fredgraph.csv?id=%s&cosd=%s" % (sid, start))))
    next(rd)
    return [(d, num(v), num(v), num(v)) for d, v in rd if num(v) is not None]


def frankfurter():
    start = (NOW - timedelta(days=760)).strftime("%Y-%m-%d")
    cur = "EUR,GBP,JPY,CHF,AUD,CAD,NZD,CNY,MXN,TRY"
    j = json.loads(get("https://api.frankfurter.dev/v1/%s..?base=USD&symbols=%s" % (start, cur), timeout=45))
    days = sorted(j["rates"].items())
    out = {}
    def ser(f):
        bars = []
        for d, r in days:
            try:
                v = f(r)
                bars.append((d, v, v, v))
            except (KeyError, ZeroDivisionError):
                pass
        return build(bars)
    for sym, (c, inv) in FX_Q.items():
        out[sym] = ser(lambda r, c=c, inv=inv: 1 / r[c] if inv else r[c])
    for sym, (a, b) in CROSS.items():
        out[sym] = ser(lambda r, a=a, b=b: r[a] / r[b])
    return out


def src_quotes():
    rows, got = [], {}
    items = [(g, s, n) for g, lst in SYMBOLS.items() for s, n in lst]
    fails = 0
    for group, sym, name in items:
        if fails >= 4:      # Yahoo refuse ce serveur : inutile d'insister
            break
        try:
            q = None
            for host in ("query1", "query2"):
                try:
                    q = parse_yahoo(get("https://%s.finance.yahoo.com/v8/finance/chart/%s?range=2y&interval=1d"
                                        % (host, urllib.parse.quote(sym)), tries=1))
                    break
                except Exception as e:
                    err = e
                    time.sleep(1)
            if q is None:
                raise err
            rows.append(dict(q, sym=sym, name=name, group=group, src="yahoo")); got[sym] = 1; fails = 0
        except Exception as e:
            fails += 1
            print("  Yahoo indisponible", sym, e, file=sys.stderr)
        time.sleep(0.7)
    missing = [(g, s, n) for g, s, n in items if s not in got]
    if missing:
        print("  repli sur FRED / BCE pour %d actifs" % len(missing), file=sys.stderr)
        try:
            fx = frankfurter()
        except Exception as e:
            fx = {}
            print("  Frankfurter", e, file=sys.stderr)
        for group, sym, name in missing:
            try:
                q = fx[sym] if sym in fx else build(bars_from_fred(FRED_Q[sym]))
                rows.append(dict(q, sym=sym, name=name, group=group, src="fred/bce"))
            except Exception as e:
                print("  cotation indisponible", sym, repr(e), file=sys.stderr)
    print("  cotations : %d/%d" % (len(rows), len(items)))
    if len(rows) < 5:
        raise RuntimeError("seulement %d/%d symboles" % (len(rows), len(items)))
    return rows


# ---------------------------------------------------------------- banques centrales (BRI)
BANKS = {"US": "Réserve fédérale", "XM": "BCE", "GB": "Banque d'Angleterre", "JP": "Banque du Japon",
         "CH": "Banque nationale suisse", "CA": "Banque du Canada", "AU": "RBA (Australie)",
         "NZ": "RBNZ (Nouvelle-Zélande)", "CN": "Banque populaire de Chine", "IN": "Inde", "BR": "Brésil",
         "MX": "Mexique", "ZA": "Afrique du Sud", "TR": "Turquie", "RU": "Russie", "KR": "Corée du Sud",
         "SE": "Suède", "NO": "Norvège", "DK": "Danemark", "PL": "Pologne", "CZ": "Tchéquie", "HU": "Hongrie",
         "RO": "Roumanie", "ID": "Indonésie", "MY": "Malaisie", "TH": "Thaïlande", "PH": "Philippines",
         "HK": "Hong Kong", "SA": "Arabie saoudite", "IL": "Israël", "CL": "Chili", "CO": "Colombie", "PE": "Pérou"}


def parse_bis(txt):
    series = {}
    for r in csv.DictReader(io.StringIO(txt)):
        v = num(r.get("OBS_VALUE"))
        if v is not None:
            series.setdefault(r["REF_AREA"], []).append((r["TIME_PERIOD"], v))
    out = []
    for code, pts in series.items():
        pts.sort()
        changes = [(d, v, round(v - pts[i - 1][1], 3)) for i, (d, v) in enumerate(pts) if i and v != pts[i - 1][1]]
        year_ago = (NOW - timedelta(days=365)).strftime("%Y-%m-%d")
        old = [v for d, v in pts if d <= year_ago]
        # historique compact : un point par mois + le dernier
        monthly = {}
        for d, v in pts:
            monthly[d[:7]] = v
        out.append({"code": code, "name": BANKS.get(code, code), "rate": pts[-1][1], "asof": pts[-1][0],
                    "lastDate": changes[-1][0] if changes else None,
                    "lastMove": changes[-1][2] if changes else None,
                    "y1": round(pts[-1][1] - old[-1], 3) if old else None,
                    "hist": sorted(monthly.items())})
    if not out:
        raise ValueError("aucune série BRI")
    return out


def src_rates():
    start = (NOW - timedelta(days=365 * 6)).strftime("%Y-%m-%d")
    url = "https://stats.bis.org/api/v1/data/WS_CBPOL/D.%s/all?startPeriod=%s&format=csv" % ("+".join(BANKS), start)
    return parse_bis(get(url, timeout=90))


# ---------------------------------------------------------------- courbes des taux
US_T = [("1 Mo", "1M"), ("3 Mo", "3M"), ("6 Mo", "6M"), ("1 Yr", "1A"), ("2 Yr", "2A"), ("3 Yr", "3A"),
        ("5 Yr", "5A"), ("7 Yr", "7A"), ("10 Yr", "10A"), ("20 Yr", "20A"), ("30 Yr", "30A")]


def parse_treasury(txt):
    rows = []
    for r in csv.DictReader(io.StringIO(txt)):
        d = datetime.strptime(r["Date"], "%m/%d/%Y").strftime("%Y-%m-%d")
        rows.append((d, [num(r.get(k)) for k, _ in US_T]))
    return rows


def curve_summary(rows, labels):
    rows = sorted(rows)
    def at(days):
        lim = (datetime.strptime(rows[-1][0], "%Y-%m-%d") - timedelta(days=days)).strftime("%Y-%m-%d")
        c = [r for r in rows if r[0] <= lim]
        return {"date": c[-1][0], "values": c[-1][1]} if c else None
    return {"labels": labels, "now": {"date": rows[-1][0], "values": rows[-1][1]},
            "m1": at(30), "y1": at(365)}


def src_curves():
    out, rows = {}, []
    for y in (NOW.year - 2, NOW.year - 1, NOW.year):
        url = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/"
               "%d/all?type=daily_treasury_yield_curve&field_tdr_date_value=%d&page&_format=csv" % (y, y))
        try:
            rows += parse_treasury(get(url, timeout=45))
        except Exception as e:
            print("  Trésor US", y, e, file=sys.stderr)
    if rows:
        labels = [l for _, l in US_T]
        out["us"] = curve_summary(rows, labels)
        i2, i10, i3m = labels.index("2A"), labels.index("10A"), labels.index("3M")
        def spread(a, b):
            return [(d, round(v[a] - v[b], 2)) for d, v in sorted(rows) if v[a] is not None and v[b] is not None]
        out["us2s10s"], out["us3m10y"] = spread(i10, i2), spread(i10, i3m)
    # zone euro (BCE, AAA)
    ten = ["3M", "6M", "1Y", "2Y", "3Y", "5Y", "7Y", "10Y", "20Y", "30Y"]
    try:
        key = "+".join("SR_" + t for t in ten)
        url = ("https://data-api.ecb.europa.eu/service/data/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.%s?startPeriod=%s&format=csvdata"
               % (key, (NOW - timedelta(days=420)).strftime("%Y-%m-%d")))
        days = {}
        for r in csv.DictReader(io.StringIO(get(url, timeout=60))):
            t = r["KEY"].rsplit("SR_", 1)[1]
            days.setdefault(r["TIME_PERIOD"], {})[t] = num(r["OBS_VALUE"])
        out["eu"] = curve_summary([(d, [round(v[t], 3) if v.get(t) is not None else None for t in ten])
                                   for d, v in days.items()], [t.replace("Y", "A") for t in ten])
    except Exception as e:
        print("  courbe BCE", e, file=sys.stderr)
    if not out:
        raise RuntimeError("aucune courbe")
    return out


# ---------------------------------------------------------------- séries macro (FRED)
FRED = [("CPIAUCSL", "Inflation US (CPI, a/a)", "yoy", "%"), ("CPILFESL", "Inflation sous-jacente US (a/a)", "yoy", "%"),
        ("PCEPILFE", "PCE sous-jacent (a/a)", "yoy", "%"), ("UNRATE", "Chômage US", "lvl", "%"),
        ("PAYEMS", "Emplois non agricoles (var. mensuelle)", "diff", "k"), ("ICSA", "Inscriptions au chômage", "lvl", ""),
        ("A191RL1Q225SBEA", "PIB US réel (t/t annualisé)", "lvl", "%"), ("RSAFS", "Ventes au détail (a/a)", "yoy", "%"),
        ("INDPRO", "Production industrielle (a/a)", "yoy", "%"), ("UMCSENT", "Confiance Michigan", "lvl", ""),
        ("M2SL", "Masse monétaire M2 (a/a)", "yoy", "%"), ("WALCL", "Bilan de la Fed (M$)", "lvl", ""),
        ("DFII10", "Taux réel US 10 ans", "lvl", "%"), ("T10YIE", "Inflation anticipée 10 ans", "lvl", "%"),
        ("BAMLH0A0HYM2", "Spread High Yield US", "lvl", "%"), ("NFCI", "Conditions financières (NFCI)", "lvl", ""),
        ("CP0000EZ19M086NEST", "Inflation zone euro (a/a)", "yoy", "%"), ("SAHMREALTIME", "Règle de Sahm (récession)", "lvl", "")]


def parse_fred(txt, mode):
    rd = csv.reader(io.StringIO(txt))
    next(rd)
    pts = [(d, num(v)) for d, v in rd if num(v) is not None]
    if mode == "diff":
        pts = [(d, round(v - pts[i - 1][1], 2)) for i, (d, v) in enumerate(pts) if i]
    elif mode == "yoy":
        by = {d[:7]: v for d, v in pts}
        res = []
        for d, v in pts:
            base = by.get("%d%s" % (int(d[:4]) - 1, d[4:7]))
            if base:
                res.append((d, round((v / base - 1) * 100, 2)))
        pts = res
    return pts


def src_macro():
    start = (NOW - timedelta(days=365 * 7)).strftime("%Y-%m-%d")
    out = []
    for sid, name, mode, unit in FRED:
        try:
            pts = parse_fred(get("https://fred.stlouisfed.org/graph/fredgraph.csv?id=%s&cosd=%s" % (sid, start)), mode)
            step = max(1, len(pts) // 160)
            hist = pts[::-1][::step][::-1]
            out.append({"id": sid, "name": name, "unit": unit, "last": pts[-1][1], "prev": pts[-2][1],
                        "date": pts[-1][0], "hist": hist})
        except Exception as e:
            print("  FRED", sid, e, file=sys.stderr)
        time.sleep(0.5)
    if len(out) < 5:
        raise RuntimeError("FRED indisponible")
    return out


# ---------------------------------------------------------------- calendrier
def src_calendar():
    # Une seule requête par passage : ce flux limite les appels répétés.
    ev = json.loads(get("https://nfs.faireconomy.media/ff_calendar_thisweek.json", tries=1))
    return [{k: e.get(k, "") for k in ("title", "country", "date", "impact", "forecast", "previous")} for e in ev]


# ---------------------------------------------------------------- actualités
GN = "https://news.google.com/rss/search?hl=fr&gl=FR&ceid=FR:fr&q="
FEEDS = [
    ("Banques centrales", "Fed", "https://www.federalreserve.gov/feeds/press_all.xml"),
    ("Banques centrales", "BCE", "https://www.ecb.europa.eu/rss/press.html"),
    ("Banques centrales", "BoE", "https://www.bankofengland.co.uk/rss/news"),
    ("Banques centrales", "BoJ", "https://www.boj.or.jp/en/rss/whatsnew.xml"),
    ("Banques centrales", "BRI", "https://www.bis.org/doclist/cbspeeches.rss"),
    ("Marchés", "FinancialJuice", "https://www.financialjuice.com/feed.ashx?xy=rss"),
    ("Marchés", "CNBC", "https://www.cnbc.com/id/100003114/device/rss/rss.html"),
    ("Marchés", "MarketWatch", "https://feeds.content.dowjones.io/public/rss/mw_topstories"),
    ("Marchés", "Bloomberg", "https://feeds.bloomberg.com/markets/news.rss"),
    ("Marchés", "Investing", "https://fr.investing.com/rss/news.rss"),
    ("Monde", "BBC", "https://feeds.bbci.co.uk/news/world/rss.xml"),
    ("Monde", "Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml"),
    ("Monde", "France 24", "https://www.france24.com/fr/rss"),
    ("Monde", "Le Monde", "https://www.lemonde.fr/international/rss_full.xml"),
    ("Monde", "DW", "https://rss.dw.com/rdf/rss-en-world"),
    ("Monde", "ONU", "https://news.un.org/feed/subscribe/fr/news/all/rss.xml"),
    ("Énergie & matières", "OilPrice", "https://oilprice.com/rss/main"),
    ("Énergie & matières", "EIA", "https://www.eia.gov/rss/todayinenergy.xml"),
    ("Géopolitique", "Google News", GN + urllib.parse.quote("géopolitique OR sanctions OR conflit when:1d")),
    ("Géopolitique", "Trump", GN + urllib.parse.quote("Trump tarifs OR Fed OR marchés when:1d")),
    ("Crypto", "CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/"),
]


def parse_feed(txt, cat, source):
    root = ET.fromstring(txt.strip())
    out = []
    for item in root.iter():
        if item.tag.split("}")[-1] not in ("item", "entry"):
            continue
        f = {}
        for c in item:
            tag = c.tag.split("}")[-1]
            if tag == "link":
                f.setdefault("link", (c.text or "").strip() or c.get("href", ""))
            else:
                f.setdefault(tag, (c.text or "").strip())
        raw = f.get("pubDate") or f.get("date") or f.get("updated") or f.get("published") or ""
        ts = None
        for fn in (parsedate_to_datetime, lambda s: datetime.fromisoformat(s.replace("Z", "+00:00"))):
            try:
                ts = fn(raw)
                break
            except Exception:
                pass
        if ts and not ts.tzinfo:
            ts = ts.replace(tzinfo=timezone.utc)
        title = re.sub(r"<[^>]+>", "", html.unescape(f.get("title", ""))).strip()
        title = re.sub(r"^FinancialJuice:\s*", "", title)
        link = f.get("link", "")
        if title and link.startswith("http"):
            out.append({"t": title[:260], "u": link, "s": source, "c": cat,
                        "d": int(ts.timestamp()) if ts else None})
    return out[:30]


def src_news():
    def one(feed):
        cat, source, url = feed
        try:
            items = parse_feed(get(url, timeout=20, tries=1), cat, source)
            return source, items
        except Exception as e:
            print("  flux", source, e, file=sys.stderr)
            return source, []
    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(one, FEEDS))
    old = previous("news")
    pool = {i["u"]: i for i in (old or {}).get("data", {}).get("items", [])}
    for _, items in res:
        for i in items:
            pool[i["u"]] = i
    if not any(items for _, items in res):
        raise RuntimeError("aucun flux")
    limit = NOW.timestamp() - 4 * 86400
    kept, per_cat = [], {}
    for i in sorted(pool.values(), key=lambda x: x["d"] or 0, reverse=True):
        if (i["d"] or 0) < limit:
            continue
        per_cat[i["c"]] = per_cat.get(i["c"], 0) + 1
        if per_cat[i["c"]] <= 150:
            kept.append(i)
    return {"items": kept, "down": [s for s, items in res if not items]}


# ---------------------------------------------------------------- COT (CFTC)
COT = {"099741": "EUR", "096742": "GBP", "097741": "JPY", "092741": "CHF", "232741": "AUD", "090741": "CAD",
       "112741": "NZD", "098662": "Dollar Index", "088691": "Or", "084691": "Argent", "085692": "Cuivre",
       "067651": "WTI", "13874A": "S&P 500", "209742": "Nasdaq 100", "043602": "T-Note 10A", "133741": "Bitcoin"}


def parse_cot(rows):
    by = {}
    for r in rows:
        by.setdefault(r["cftc_contract_market_code"], []).append(
            (r["report_date_as_yyyy_mm_dd"][:10],
             int(num(r["noncomm_positions_long_all"]) or 0), int(num(r["noncomm_positions_short_all"]) or 0)))
    out = []
    for code, pts in by.items():
        pts.sort()
        nets = [l - s for _, l, s in pts]
        d, l, s = pts[-1]
        rng = max(nets) - min(nets)
        out.append({"name": COT.get(code, code), "date": d, "long": l, "short": s, "net": l - s,
                    "chg": nets[-1] - nets[-2] if len(nets) > 1 else None,
                    "idx": round((nets[-1] - min(nets)) / rng * 100) if rng else 50,
                    "hist": [(p[0], n) for p, n in zip(pts, nets)]})
    if not out:
        raise ValueError("COT vide")
    return out


def src_cot():
    codes = ",".join("'%s'" % c for c in COT)
    since = (NOW - timedelta(days=365)).strftime("%Y-%m-%dT00:00:00")
    q = urllib.parse.urlencode({"$where": "cftc_contract_market_code in(%s) AND report_date_as_yyyy_mm_dd > '%s'"
                                % (codes, since), "$limit": 5000})
    return parse_cot(json.loads(get("https://publicreporting.cftc.gov/resource/6dca-aqww.json?" + q, timeout=45)))


SOURCES = {"quotes": src_quotes, "rates": src_rates, "curves": src_curves, "macro": src_macro,
           "calendar": src_calendar, "news": src_news, "cot": src_cot}


def main():
    os.makedirs(OUT, exist_ok=True)
    status = {}
    for name, fn in SOURCES.items():
        print("->", name)
        try:
            doc = {"updated": int(NOW.timestamp()), "data": fn()}
            status[name] = {"ok": True, "updated": doc["updated"]}
        except Exception as e:
            print("  ECHEC", name, e, file=sys.stderr)
            doc = previous(name)
            status[name] = {"ok": False, "updated": (doc or {}).get("updated"), "error": str(e)[:160]}
        if doc:
            with open(os.path.join(OUT, name + ".json"), "w", encoding="utf-8") as f:
                json.dump(doc, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(OUT, "status.json"), "w", encoding="utf-8") as f:
        json.dump({"run": int(NOW.timestamp()), "sources": status}, f, ensure_ascii=False)
    print(json.dumps(status, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
