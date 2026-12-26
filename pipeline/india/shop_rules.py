"""What counts as a take-away liquor shop, from its name, map category and state."""
import re

SHOP_CATS = {"liquor_store", "beer_wine_spirits_store"}
RETAIL = {"shopping", "grocery_store", "food_and_beverage_store", "department_store", "convenience_store", "warehouse_club_store"}
DRINKS = {"bar", "pub", "beer_bar", "wine_bar", "lounge", "winery", "food_and_drink", "whiskey_bar", "shopping"}
# Sale of alcohol is banned by law, so nothing is listed here
DRY = {"IN-BR": "Bihar", "IN-GJ": "Gujarat", "IN-NL": "Nagaland", "IN-MZ": "Mizoram"}

# The name alone says it is a liquor shop
STRONG = re.compile(r"""\bwine\s*-?\s*(&|and|n)?\s*(beer|liquor)?\s*-?(shop+e*|store|mart|centre|center|corner|palace|land|world|gate|house|paradise|outlet|point|zone|boutique|gallery|cellar|depot|merchant|trader|bazaar|bazar|supermarket)s?\b
  |\bbeer\s*(&|and|n)?\s*(wine)?\s*(shop+e*y?|store|mart|outlet|zone)s?\b
  |\bwines\b|\bliquors?\b|\bliqou?r\b|\bliquidz\b|\bbrandy\s+shop|\bbeer\s*(and|&)\s*(brandy|wine)|\bwine\s*(and|&|n)\s*(beer|spirits?|liquors?)
  |\benglish\s+(wine|liquor)|\bimfl\b|\bforeign\s+liquou?r
  |\bf\.?\s?l\.?\s*[-.]?\s*(cum\s*)?(off|shop)\b|\boff[\s-]*(shop|counter)\b
  |\bmrp\s+(wines?|liquor|out\s?let|shop|bar)|\bmsil\b|\btonique\b|\bmadhuloka\b|\bspirit[sz]?\s+zone|\bdrops\s+total
  |\btasmac\b|\bbevco\b|\b(kerala\s+(state\s+)?)?beverages?\s+c\w*p\w*r\w*|\bbeverages\s+outlet|\bconsumerfed\b.*(liquor|foreign|wine)
  |\btheka\b.*\b(sh?ar+a+b|shrab|daa?ru|des[hi]+|angre[zj]i|english|wine|beer)|\b(sh?ar+a+b|shrab|daa?ru|des[hi]+|angre[zj]i|english|wine|beer)\b.*\btheka\b
  |\bsh?ar+a+b\s+(ki\s+)?(du[ck]an|dukaan|shop|theka)|\bmadira\s+(shop|dukan|du[ck]aan|sa)|\bmadira\s+pas|\bcomposite\s+(liquor|wine|sh?arab|shop)|\benglish\s+model\s+shop|\bmodel\s+(wine|shop\s+(wine|beer))
  |शराब|मदिरा|वा[इई]न\s*(शॉप|शोप|स्टोर|शाप)|वाइन्स|वाईन्स|बी?ि?यर\s*(शॉप|शॉपी|की)|बिअर\s*शॉपी
  |মদের\s*দোকান|বিলাতি\s*মদ|বিদেশি\s*মদ|ওয়াইন|ਸ਼ਰਾਬ|ਠੇਕਾ|వైన్|మద్యం|ബെവ്കോ|ബിവറേജ|മദ്യ(ശാല|ഷാപ്പ|വിൽപ)|ವೈನ್|ಮದ್ಯದಂಗಡಿ|ಮದ್ಯದ\s|டாஸ்மாக்|மதுபான|ଵିଦେଶୀ\s*ମଦ|ମଦ\s*ଦୋକାନ|વાઇન""", re.I | re.X)
WEAK = re.compile(r"\bwine\b|\bspirit[sz]?\b|\bbooze\b|\btheka\b|\bdaa?ru\b|\bcellar\b|\bwhisk(e?y|ies)\b|\bmodel\s+shop\b|\btipple|\balco", re.I)   # trusted only with a retail category
SPIRITS = re.compile(r"^[\w\s.&'-]*\bspirit[sz]?(\s+(zone|world|mart|wines?|house|hub))?$|\bscotch\s?yard\b|liquor\s?hive", re.I)
# Never a shop, whatever else the name says
NOT = re.compile(r"""\btoo?dd?y\b|\bchits?\b|chit\s?fund|\btours\b|addict|rehab|helpline|school|college|temple|mandir|church|associat|union\b|ಸಂಘ|সংঘ|festival|vineyard|winer(y|ies)
  |distiller|brewer|\bbreweries|dining|\bdine\b|restro|resta\b|\brest\b|kitchen|(?<!liquor\s)lounge|\bpub\b|parlou?r|\bcoffee
  |de-wine|marriage|\bskin|fashion|garment|jewel|perfume|software|automation|\bpets?\b|\bpaan\b|non.?alcohol|no\salcohol|alcohol\s?free|home\s?made|wine\s*red|saree|textile|house\sof\sspirits?\sfilm
  |united\s(spirit|liquors\sco)|holy\s?spirit|stationer|\bpens?\b|vinchur|sky\s?bar|cocktail|kinvah|marketing|headquarters|head\soffice|corporate\soffice|godown|msil\s(house|bhavan|factory)|\bdepot\s(no|office)
  |\bchai\b|\btea\b|juice|milk|\bghee|dawakhana|\bgym\b|fitness|supplement|salon|\bspa\b|massage|music|studio|comedy|academy|institute|classes|training|photograph|tattoo
  |spiritual|\bfoods\b|food\s*(&|and)|soft\s?drink|cold\s?drink|coca|pepsi|mukt|मुक्त|मंदिर|निषेध|विरोध|नशा|शराबी|बीमारी|\bnasha|prohibition|excise|आबकारी|\bpolice|\bcourt|consult|solution|technolog|\binc\b|print|packag|bottle\s?(cap|suppl)|\bempty|scrap
  |vending|furniture|interior|construction|transport|cargo|logistic|electronic|tyre|licen[cs]e|test(ing)?\b|\bnews\b|\bfoundation|\btrust\b|samiti|society|foreign\s+(lang|exchange)|homeo|clinic|pharma
  |\bration\b|hostel|\broom\b|civil\s+supplies|petrol|visitor|event|wedding|hookah|hukka|poultry|bakery|biryani|dairy|\btwine|manufactur|importer|imports\b|industr|sugar|division\b|\blockers|\bbhang\b|\btasting""", re.I | re.X)
# Usually not a shop, unless the name plainly says "wine shop", "off shop" and so on ("Hotel Nikhil Wine Shop")
SOFT = re.compile(r"""\btour|travel|\bcafe|\bcafé|restaurant|hotel|resort|lodg|residency|\bglass|toys|warehouse|\bgirls|\bmens?\b|ministr|water|soda|suppl(y|iers)|rack|mobile|\bcar\b|garage|\bauto|welfare|hospital|medic
  |party\s|chicken|mutton|\bfish|\begg|sweets|dhaba|\bfarm|agro|kabadi""", re.I | re.X)
SURE = re.compile(r"\b(wine|beer|liquor)s?\s*(&|and)?\s*(wine|beer)?\s*(shop|store|mart|outlet|garage|warehouse|rack|supply)|\boff\s*-?(shop|counter)|\bl-?1\s+liquor|\bcellar\s+wine|g-?\s?town\s+wines|\btravell?ers\s+wines", re.I)
CORPORATE = re.compile(r"\blimited\b|\bltd\b|\bpvt\b|beverages(?!\s+(corp|outlet))|\btraders?\b|enterprises|importers?|distributors?|wholesale", re.I)
SHOPPY = re.compile(r"\bwines?\b.*(shop|store|mart|trader)|liquors?\s*(shop|store|mart)|\boff\s*shop|\bbeer\s*shop|(kerala.*beverages?\s+c\w*p|^beverages?\s+corporation)|wholesale\s+wine", re.I)
BAR = re.compile(r"\bbar\b|\bon\s*shop\b|\bahata\b|बार\b", re.I)
BAR_OK = re.compile(r"\bmrp\b|\boff\b|\bwines?\s*(shop|store|mart)|liquor\s*(shop|store|mart)", re.I)
# Government country-liquor shops sell neither wine nor beer. In these states one shop sells both, so the name proves nothing there.
COUNTRY = re.compile(r"\bdes[hi]+\b|\bcountry\s+(liquor|spirit)|\bc\.?\s?s\.?\s*(shop|off)|\bdeshi\b|देशी|देसी|\btoo?dd?y\b|\bkall?u\s?sha?p|\bsha+pp?u?\b|\barrack\b|\bbhang\b|\bhandia\b|দেশি", re.I)
NOT_COUNTRY = re.compile(r"english|angre[zj]i|अंग्रेजी|अँग्रेजी|foreign|विदेशी|f\.?\s?l\b|wine|beer|composite|कंपोज", re.I)
BOTH = {"IN-MP", "IN-RJ", "IN-PB", "IN-HR", "IN-HP", "IN-CH", "IN-JK"}

PARLOUR = re.compile(r"\bbeer\s*(and|&)\s*wine\b|\btoddy\b", re.I)
EATERY = {"cafe", "coffee_shop", "restaurant", "indian_restaurant", "fast_food_restaurant", "tea_room", "dessert_shop", "bakery"}
SOLD = re.compile(r"wine|liquor|sh?ar+a+b|daa?ru|beer\s*shop|\boff\b", re.I)
# Filed as liquor stores on the map, but they are something else
WRONG = {x.lower() for x in """Ajmal Perfumes - Exclusive Kiosks|Shree Siddivinayak Estate Dealers|Alcoholfreeshop|99bakerssikkim|Star city mall|Tech Wizardry Chandmari Guwahati
Sambhal Road Bypass Moradabad|Ujjaini, Madhya Pradesh 452020|Francis Wacziarg Group, Delhi|Louis Vuitton - Moet Hennesy|Bacardi|Upper Deck by Sterling V Grand|Homeworld Group|คนติดหนังไทย|Lokenath Aqua Enterprise
Prabhat Trade Links|BBQ Theka|LetsBuyDrink.com|Spirit Of The Earth|Eagle Wings India|Seemant Nagar|Kegwerks|Pepin De Raisin|Sikand Group|Beam Global Spirits & Wine India|Beam Global Spirits and Wine
Original Choice Deluxe Whiskey|Friends Ship Day Special|दबंग गडरिया अमन पाल|Girls Hub|De Vries Premium Wines|Sonarys Fine Wines|Vallonne wines|The Liquor Industry|Kingberry Strawberry W
Local Bar|Golden Arrow Welfare Complex|Theka Coffee Desi|Spiritz Life Style|Mood|Asor|Tasmac Restaurant|Brew Whale Craft Beer|Wine Park Experience Store|Seasons Wine Project|Fancy Bottle Store|Homemade Wines""".replace("\n", "|").split("|")}

def named(name):
    """True when the name itself, and not just the map category, says liquor shop."""
    return bool(STRONG.search(name) or SPIRITS.search(name.strip()) or WEAK.search(name))

def classify(name, cat, state, mapped=False):
    """True for a shop that sells bottles to take away. mapped: a person tagged it as a liquor shop on OpenStreetMap."""
    n = name.strip()
    if state in DRY or NOT.search(n): return False
    if mapped: return n.lower() not in ("nexus mall koramangla", "sula") and not (re.search("hotel|restaurant", n, re.I) and not SURE.search(n)) and not (BAR.search(n) and not BAR_OK.search(n)) and not (COUNTRY.search(n) and not NOT_COUNTRY.search(n) and state not in BOTH)
    if n.lower() in WRONG: return False
    if SOFT.search(n) and not SURE.search(n): return False
    if re.search("restaurant", n, re.I) and BAR.search(n): return False
    if re.search(r"\bmsil\b|beverages corp", n, re.I) and state not in ("IN-KA", "IN-KL"): return False
    if state == "IN-KL" and PARLOUR.search(n) and not SURE.search(n): return False   # "beer and wine" is a bar licence there
    if cat in EATERY and not SOLD.search(n): return False
    if BAR.search(n) and not BAR_OK.search(n): return False          # bars charge above MRP
    if COUNTRY.search(n) and not NOT_COUNTRY.search(n) and state not in BOTH: return False
    if CORPORATE.search(n) and not SHOPPY.search(n): return False
    if STRONG.search(n): return True
    if cat in DRINKS and SPIRITS.search(n): return True
    return cat in SHOP_CATS or bool(WEAK.search(n)) and cat in RETAIL
