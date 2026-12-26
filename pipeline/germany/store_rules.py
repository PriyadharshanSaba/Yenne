"""What counts as a store that sells alcohol to take away in Germany, from its OpenStreetMap tags.

Supermarkets, drinks markets, kiosks, convenience stores and petrol station shops may all sell it without a special licence."""
import re
from pipeline.entities import StoreType

SHOPS = {
    "supermarket": StoreType.SUPERMARKET,
    "beverages": StoreType.DRINKS_MARKET,
    "alcohol": StoreType.LIQUOR_SHOP,
    "wine": StoreType.WINE_SHOP,
    "convenience": StoreType.CONVENIENCE,
    "kiosk": StoreType.KIOSK,
}
GENERIC_NAME = {
    StoreType.SUPERMARKET: "Supermarket", StoreType.DRINKS_MARKET: "Drinks store", StoreType.LIQUOR_SHOP: "Liquor shop", StoreType.WINE_SHOP: "Wine shop",
    StoreType.CONVENIENCE: "Convenience store", StoreType.KIOSK: "Kiosk", StoreType.PETROL_STATION: "Petrol station",
}
NO_ENTRY = {"private", "no", "customers", "employees", "members"}
# Mapped as small shops, but known for other things
OTHER = re.compile(r"reformhaus|weltladen|eine.welt|\bhanf|\bcbd\b|cannabis|vape|automat|verkaufsbox|bäckerei|\bimbiss|döner|wurst|\beis\b|eisdiele|blumen|apotheke|fahrkarten|milchtankstelle|unverpackt|^hermes\b|^woolworth$", re.I)

JUICE_OR_TEA = re.compile(r"\btea\b|boba|\btee|tee(land|haus|laden|stube)|saft|kaffee|coffee|sodawasser|wasserwerkstatt", re.I)
SELLS_ALCOHOL_TOO = re.compile(r"getränk|wein|whisk|spirit|bier|likör", re.I)


def type_of(tags):
    """The kind of store, or None when it is something else."""
    if tags.get("access") in NO_ENTRY or "no" in (tags.get(k) for k in ("alcohol", "drink:alcohol", "sells:alcohol")) or tags.get("wholesale") == "only": return None
    if "vending" in tags or "vending_machine" in tags: return None
    if tags.get("amenity") == "fuel": return StoreType.PETROL_STATION if _has_shop(tags) else None
    kind = SHOPS.get(tags.get("shop"))
    if kind in (StoreType.CONVENIENCE, StoreType.KIOSK) and OTHER.search(tags.get("name", "")): return None
    if kind is StoreType.DRINKS_MARKET and JUICE_OR_TEA.search(tags.get("name", "")) and not SELLS_ALCOHOL_TOO.search(tags["name"]): return None
    return kind


def _has_shop(tags):
    """Pumps without staff sell nothing to drink."""
    is_unstaffed = tags.get("automated", "no") != "no" or tags.get("shop") in ("no", "gas") or tags.get("hgv") == "only" or tags.get("self_service") == "only"
    return not is_unstaffed


def name_of(tags, kind):
    return next((" ".join(tags[k].split()) for k in ("name", "brand", "operator") if tags.get(k, "").strip()), GENERIC_NAME[kind])
