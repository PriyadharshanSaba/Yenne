"""What sells alcohol to take away in New Zealand.

Only bottle stores, supermarkets and real grocery stores may (Sale and Supply of Alcohol Act 2012). Dairies, convenience stores and
petrol stations may not. Supermarkets sell beer and wine only, and none at all where a licensing trust holds the monopoly."""
import re
from pipeline.entities import StoreType

LICENSED_CHAINS = re.compile(r"^(woolworths|countdown|new world|pak.?n.?save|four square|fresh ?choice|super ?value|farro|moore wilson)", re.I)
BOTTLE_STORE = re.compile(r"liquou?r|liqour|bottle.?o\b|\bwines?\b|\bspirits\b|glengarry|\bcellars?\b", re.I)
NOT_A_STORE = re.compile(r"hell pizza|click & (connect|collect)|restaurant|\bcafe\b|café|kombucha|wholesale|distribut|import|\bltd head|\bbar\b(?!.*(liquor|wine))", re.I)
GENERIC_NAME = {StoreType.SUPERMARKET: "Supermarket", StoreType.LIQUOR_SHOP: "Bottle store", StoreType.WINE_SHOP: "Wine shop"}

# Licensing trusts with a monopoly: West Auckland, Invercargill, and Mataura with the towns around it
TRUST_BOARDS = {"Henderson-Massey Local Board Area", "Waitakere Ranges Local Board Area", "Whau Local Board Area", "Invercargill City", "Gore District"}
TRUST_TOWNS = {"Edendale", "Wyndham", "Tokanui"}
UPPER_HARBOUR, UPPER_HARBOUR_EAST = "Upper Harbour Local Board Area", 174.665      # its western half, Hobsonville and Whenuapai, is West Auckland


def type_of(tags):
    shop, name = tags.get("shop"), tags.get("name") or tags.get("brand") or ""
    if NOT_A_STORE.search(name) or tags.get("access") in ("private", "no"): return None
    if LICENSED_CHAINS.search(tags.get("brand") or name): return StoreType.SUPERMARKET
    if shop == "alcohol": return StoreType.LIQUOR_SHOP
    if shop == "wine": return StoreType.WINE_SHOP
    if shop == "beverages" and BOTTLE_STORE.search(name): return StoreType.LIQUOR_SHOP
    return None                          # other food shops rarely hold a licence, and the map can't say which

def name_of(tags, kind): return tags.get("name") or tags.get("brand") or GENERIC_NAME[kind]


def is_under_trust(board, town, lon):
    """Is this in an area where only the licensing trust sells alcohol?"""
    return board in TRUST_BOARDS or town in TRUST_TOWNS or board == UPPER_HARBOUR and lon < UPPER_HARBOUR_EAST
