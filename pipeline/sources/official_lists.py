"""Downloads the shop lists that pipeline/india/build_official.py reads.

TASMAC (Tamil Nadu) and Bevco (Kerala) come through other people's GitHub copies, so they are only as fresh as those.
CSMCL (Chhattisgarh) is the government's own report page.
"""
import html, http.cookiejar, json, os, re, urllib.parse, urllib.request

TASMAC = "https://raw.githubusercontent.com/reclaimchennai/tasmac-ledger/HEAD/opendata/shops/shops.csv"
BEVCO = "https://raw.githubusercontent.com/sebukurian555/bevco-app/HEAD/backend/src/main/resources/outlets.json"
CSMCL = "https://excise.cg.nic.in/csmcl/ShopList"
FORM = "ctl00$ContentPlaceHolder2$"
FILES = ("tasmac.csv", "csmcl.json", "bevco.json")       # in the order build_official.py takes them
CSMCL_COLUMNS = ["Srno", "Div_Name", "District_Name", "Shop_ID", "Shop_Name", "Flag"]


def _get(opener, url, form=None):
    data = urllib.parse.urlencode(form).encode() if form else None
    with opener.open(url, data, timeout=90) as answer: return answer.read().decode("utf-8", "replace")

def _table(page):
    text = lambda cell: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", cell))).strip()
    rows = ([text(c) for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, re.S)] for row in re.findall(r"<tr[^>]*>(.*?)</tr>", page, re.S))
    return [r for r in rows if len(r) >= 3]

def _csmcl():
    """The page answers only to its own form, sent back with its hidden fields and cookie."""
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    page = _get(opener, CSMCL)
    hidden = {name: html.unescape(value) for name, value in re.findall(r'<input type="hidden" name="([^"]+)"[^>]*?value="([^"]*)"', page)}
    rows = _table(_get(opener, CSMCL, {**hidden, FORM + "ddlzone": "0", FORM + "ddlsubdist": "0", FORM + "ddlshoptype": "0", FORM + "btnregister": "Show Report"}))
    if len(rows) < 100 or rows[0] != CSMCL_COLUMNS: raise ValueError("CSMCL's page has changed")
    return json.dumps(rows, ensure_ascii=False)

def _tasmac():
    text = _get(urllib.request.build_opener(), TASMAC)
    if "shop_class" not in text[:2000] or text.count("\n") < 1000: raise ValueError("the TASMAC list has changed")
    return text

def _bevco():
    text = _get(urllib.request.build_opener(), BEVCO)
    if len(json.loads(text)["outlets"]) < 100: raise ValueError("the Bevco list has changed")
    return text


def fetch(folder):
    """All or nothing: a missing list would look like closed shops."""
    os.makedirs(folder, exist_ok=True)
    for name, read in zip(FILES, (_tasmac, _csmcl, _bevco)):
        text = read()
        with open(os.path.join(folder, name), "w") as file: file.write(text)
