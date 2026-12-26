"""When a store lists no hours: the times when most stores like it are open."""
import collections
from pipeline.entities import Basis, OpeningHours

PEERS = 15                               # fewer listed ones say too little
SHARE = .75                              # of the peers must be open
STEP, LAST = 30, 1800                    # minutes; a day's hours may run to 06:00 the next morning


def _days(week): return [[tuple(map(int, span.split("-"))) for span in day.split(",") if span] for day in week.split("|")]

def _common_day(days):
    """The spans in which at least SHARE of the stores are open."""
    spans, start = [], None
    for minute in range(0, LAST + STEP, STEP):
        is_open = minute < LAST and sum(any(a <= minute and minute + STEP <= b for a, b in day) for day in days) >= SHARE * len(days)
        if is_open and start is None: start = minute
        elif not is_open and start is not None: spans.append(f"{start}-{minute}"); start = None
    return ",".join(spans)

def _common_week(weeks): return "|".join(_common_day(day) for day in zip(*map(_days, weeks)))


class UsualHours:
    """Looks at the closest peers first: same brand in the same state, then the same brand anywhere, then the same type."""
    GROUPS = (lambda s: (s.type, s.brand, s.region) if s.brand else None, lambda s: (s.type, s.brand) if s.brand else None,
              lambda s: (s.type, "", s.region), lambda s: (s.type,))

    def __init__(self, stores):
        self._weeks, self._usual = collections.defaultdict(list), {}
        for s in stores:
            if s.hours:
                for key in self._keys(s): self._weeks[key].append(s.hours.week)

    def _keys(self, store): return [k for k in (group(store) for group in self.GROUPS) if k]

    def of(self, store):
        for key in self._keys(store):
            if len(self._weeks[key]) < PEERS: continue
            if key not in self._usual: self._usual[key] = _common_week(self._weeks[key])
            if self._usual[key].strip("|"): return OpeningHours(self._usual[key], Basis.USUAL)
        return None


def fill_in_usual_hours(stores):
    usual = UsualHours(stores)
    for store in stores: store.hours = store.hours or usual.of(store)
