"""The things this pipeline is about. Nothing here knows where the data came from or how it is stored."""
from dataclasses import dataclass, field
from enum import Enum


class StoreType(str, Enum):
    WINE_SHOP = "wine_shop"              # India: any licensed take-away shop. Germany: a wine merchant
    MRP_OUTLET = "mrp_outlet"            # Karnataka's government shops, sold at the printed price
    GOVERNMENT = "government"            # other state-run shops
    LIQUOR_SHOP = "liquor_shop"
    DRINKS_MARKET = "drinks_market"
    SUPERMARKET = "supermarket"
    CONVENIENCE = "convenience"
    KIOSK = "kiosk"
    PETROL_STATION = "petrol_station"


class Certainty(str, Enum):
    EXACT = "exact"
    UNCONFIRMED = "unconfirmed"          # weak evidence, or a neighbour's position
    APPROXIMATE = "approximate"          # known only by locality


class Basis(str, Enum):
    """How opening hours are known. The states' own rules (permitted, unverified) live in data/regions."""
    LISTED = "listed"                    # published for this very store
    USUAL = "usual"                      # when most stores like it in the same state are open


@dataclass(frozen=True)
class OpeningHours:
    """Eight days, Monday to Sunday and then public holidays, as text: "600-1320|...". See opening-hours.js."""
    week: str
    basis: Basis


@dataclass
class Store:
    name: str
    lat: float
    lon: float
    type: StoreType
    country: str
    region: str = ""                     # ISO code of the state
    city: str = ""
    area: str = ""
    address: str = ""
    brand: str = ""
    certainty: Certainty = Certainty.EXACT
    hours: OpeningHours | None = None    # None: only what the state allows is known
    source: str = field(default="osm")


@dataclass(frozen=True)
class Area:
    """A town or neighbourhood a person can choose instead of using GPS."""
    name: str
    within: str
    lat: float
    lon: float
    weight: int                          # lower for bigger, busier places
    is_town: bool


@dataclass
class CountryData:
    """Everything the app knows about one country."""
    rules: dict                          # as in data/regions
    stores: list[Store]
    areas: list[Area]
    dry_outlines: dict = field(default_factory=dict)       # {state: rings of [lon, lat]}, where selling is banned
    outline: list = field(default_factory=list)            # rings of [lon, lat] around the whole country, a little wide
