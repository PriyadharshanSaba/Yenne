"""What differs between two sets of stores: opened, closed, moved, renamed, other hours."""
import collections, csv
from dataclasses import dataclass
from pipeline.entities import Store
from pipeline.mapped_stores import NeighbourGrid, metres

MOVED, RENAMED = 400, 40                 # metres within which it is still the same store. NeighbourGrid sees no farther than MOVED
LOSS, FEW = .05, 3                       # a region losing more than this share, and more than a few stores, points to a broken source


@dataclass
class Change:
    kind: str
    store: Store                         # as it is now, or as it was when it closed
    detail: str = ""


def _spot(s): return s.name.lower(), s.type, s.lat, s.lon

def _pair(old, new):
    """Each old store with its new self. The surest matches are made first."""
    pairs, spots = [], collections.defaultdict(list)
    for s in new: spots[_spot(s)].append(s)
    rest = []
    for s in old:
        same = spots[_spot(s)]
        if same: pairs.append((s, same.pop()))
        else: rest.append(s)
    grid, taken = NeighbourGrid(s for left in spots.values() for s in left), set()
    for is_same in (lambda a, b, d: d < MOVED and a.name.lower() == b.name.lower(), lambda a, b, d: d < RENAMED and a.type is b.type):
        near = sorted(((metres(a, b), i, a, b) for i, a in enumerate(rest) for b in grid.around(a) if id(b) not in taken and is_same(a, b, metres(a, b))), key=lambda p: p[:2])
        matched = set()
        for _, i, a, b in near:
            if i in matched or id(b) in taken: continue
            matched.add(i); taken.add(id(b)); pairs.append((a, b))
        rest = [a for i, a in enumerate(rest) if i not in matched]
    return pairs, rest, [s for left in spots.values() for s in left if id(s) not in taken]


def compare(old, new):
    pairs, closed, opened = _pair(old, new)
    changes = [Change("closed", s) for s in closed] + [Change("opened", s) for s in opened]
    for a, b in pairs:
        if a.name.lower() != b.name.lower(): changes.append(Change("renamed", b, f"was {a.name}"))
        if metres(a, b) > 20: changes.append(Change("moved", b, f"{metres(a, b):.0f} m"))
        if a.hours != b.hours: changes.append(Change("hours", b, f"{a.hours.week if a.hours else 'none'} -> {b.hours.week if b.hours else 'none'}"))
    return sorted(changes, key=lambda c: (c.store.country, c.store.region, c.kind, c.store.city, c.store.name))


def count_by_region(stores): return collections.Counter((s.country, s.region) for s in stores)

def suspicious_losses(old, new):
    """Regions that lost so many stores that a source is more likely broken than the stores closed."""
    before, after = count_by_region(old), count_by_region(new)
    return [(region, n, after[country, region]) for (country, region), n in sorted(before.items())
            if not after[country, region] or n - after[country, region] > max(FEW, n * LOSS)]


def write_csv(changes, path):
    with open(path, "w", newline="") as file:
        out = csv.writer(file)
        out.writerow(["change", "country", "region", "city", "name", "type", "source", "detail", "map"])
        for c in changes:
            s = c.store
            out.writerow([c.kind, s.country, s.region, s.city, s.name, s.type.value, s.source, c.detail, f"https://www.google.com/maps/search/?api=1&query={s.lat},{s.lon}"])
