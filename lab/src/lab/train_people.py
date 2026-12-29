"""Made-up people for the training documents.

Other names, streets, companies and formats than in the test documents. Towns are a public list
and may be the same. One name in ten is kept back for the development documents.
"""

import json
import random
import zlib
from functools import cache

from .documents import FORMS  # noqa: F401  (same fields as the test documents)
from .lexicon import FILE, test_words
from .people import MONTHS, World, _social_check, _tax_check

STEMS = ["Linden", "Eichen", "Buchen", "Birken", "Ahorn", "Kastanien", "Tannen", "Mühlen", "Kirch", "Schul", "Burg", "Schloss", "Brunnen", "Wald", "Feld", "Wiesen", "See", "Ufer", "Brücken", "Tal", "Höhen", "Sonnen", "Blumen", "Tulpen", "Nelken", "Flieder", "Amsel", "Drossel", "Finken", "Lerchen", "Falken", "Fuchs", "Hasen", "Reh", "Hirsch", "Post", "Markt", "Rathaus", "Kloster", "Pfarr", "Kapellen", "Friedhof", "Industrie", "Werk", "Gewerbe", "Hafen", "Kanal", "Weiden", "Erlen", "Eschen", "Ulmen", "Holunder", "Schlehen", "Sand", "Stein", "Kies", "Lehm", "Berliner", "Leipziger", "Kölner", "Dresdner", "Münchner", "Bremer", "Ulmer", "Breslauer", "Danziger", "Stettiner", "Frankfurter", "Nord", "Süd", "West", "Ost", "Mittel", "Ober", "Unter", "Neu", "Alt", "Lang", "Kurz", "Breit", "Weinberg", "Winzer", "Reben", "Acker", "Garten", "Obst", "Apfel", "Kirsch", "Birnen", "Turm", "Tor", "Wall", "Graben", "Damm", "Deich", "Mönch", "Bischof", "König", "Kaiser", "Herzog", "Bach", "Quell"]
ENDS = ["straße", "straße", "straße", "str.", "str.", "weg", "weg", "gasse", "allee", "platz", "ring", "ufer", "steig", "pfad", "damm", "hof", "stieg"]
FIXED = """Am Anger|Am Bahndamm|Am Stadtpark|Am Rain|Am Steinbruch|Auf der Heide|Auf dem Kamp|Im Grund
Im Wiesental|Im Rosengarten|In der Aue|In den Gärten|An der Kirche|An der Bleiche|An den Teichen
Hinter der Mauer|Hinter den Höfen|Vor dem Tor|Zur Alten Mühle|Zum Steinberg|Zur Schleuse|Bei der Eiche
Unterm Berg|Oberer Weg|Untere Zeile|Große Bleiche|Kleine Gasse|Lange Reihe|Neuer Wall|Alter Markt
Straße der Einheit|Platz der Freiheit|Straße des Friedens|Ernst-Thälmann-Ring|Markt|Dorfplatz
Alte Landstraße|Hohe Straße|Breiter Weg|Krumme Lanke""".replace("\n", "|").split("|")
EN_STEMS = ["Church", "Station", "Mill", "Park", "Victoria", "Albert", "Queen", "King", "Green", "High", "Low", "Oak", "Elm", "Ash", "Cedar", "Maple", "Chapel", "Bridge", "River", "Meadow", "Orchard", "School", "Castle", "Abbey", "Priory", "Manor", "Grange", "Windsor", "York", "London", "Bristol", "Farm", "Field", "Hill", "Spring", "West", "East", "North", "South", "New", "Old"]
EN_ENDS = ["Road", "Road", "Street", "Street", "Lane", "Avenue", "Close", "Drive", "Way", "Gardens", "Terrace", "Crescent", "Court", "Grove"]
EN_TOWNS = ["London", "Leeds", "Bristol", "York", "Bath", "Oxford", "Cambridge", "Derby", "Hull", "Preston", "Exeter", "Norwich", "Reading", "Glasgow", "Edinburgh", "Cardiff", "Swansea", "Belfast", "Luton", "Dover", "Whitby", "Kendal", "Truro", "Ely", "Wells", "Durham", "Lincoln", "Stoke-on-Trent", "Newcastle_upon_Tyne", "Milton_Keynes", "King's_Lynn", "Bury_St_Edmunds", "St_Albans"]
BIG = """Berlin|Hamburg|München|Köln|Frankfurt|Frankfurt am Main|Stuttgart|Düsseldorf|Leipzig|Dortmund
Essen|Bremen|Dresden|Hannover|Nürnberg|Duisburg|Bochum|Wuppertal|Bielefeld|Bonn|Münster|Mannheim
Karlsruhe|Augsburg|Wiesbaden|Mönchengladbach|Gelsenkirchen|Aachen|Braunschweig|Kiel|Chemnitz|Halle
Magdeburg|Freiburg|Krefeld|Mainz|Lübeck|Erfurt|Oberhausen|Rostock|Kassel|Hagen|Potsdam|Saarbrücken
Hamm|Ludwigshafen am Rhein|Mülheim|Leverkusen|Osnabrück|Solingen|Heidelberg|Darmstadt|Herne|Neuss
Regensburg|Paderborn|Ingolstadt|Offenbach am Main|Würzburg|Fürth|Ulm|Heilbronn|Pforzheim|Wolfsburg
Göttingen|Bottrop|Reutlingen|Koblenz|Bremerhaven|Jena|Erlangen|Moers|Cottbus|Siegen|Hildesheim|Gera
Frankfurt (Oder)|Brandenburg an der Havel|Neustadt an der Weinstraße|Neustadt (Aisch)|Bad Oldesloe
Limburg an der Lahn|Rothenburg ob der Tauber|Villingen-Schwenningen|Bergisch Gladbach|Bad Kreuznach
Bad Salzuflen|St. Ingbert|St. Wendel|Weiden i. d. OPf.|Landsberg am Lech|Kempten (Allgäu)|Rheine
Lutherstadt Wittenberg|Schwäbisch Hall|Idar-Oberstein|Annaberg-Buchholz|Königs Wusterhausen|Husum
Hann. Münden|Marburg|Gießen|Fulda|Konstanz|Tübingen|Esslingen am Neckar|Lörrach|Emden|Celle|Stade
Berlin-Neukölln|Hamburg-Altona|Köln-Ehrenfeld|Horb am Neckar|Burg (Spreewald)|Buchholz in der Nordheide
""".strip().replace("\n", "|").split("|")
TRADES = ["Bau", "Elektro", "Sanitär", "Metallbau", "Immobilien", "Logistik", "Software", "Reisen", "Druckerei", "Bäckerei", "Gartenbau", "Möbel", "Optik", "Textil", "Pharma", "Energie", "Consulting", "Spedition", "Holzbau", "Medien", "Versicherung", "Steuerberatung", "Dachdeckerei", "Malerbetrieb", "Fahrschule", "Apotheke", "Buchhandlung"]
LEGAL = ["GmbH", "GmbH", "GmbH", "AG", "KG", "OHG", "e.K.", "UG_(haftungsbeschränkt)", "GmbH_&_Co._KG", "eG", "e.V."]
BRANDS = ["Alpha", "Nova", "Terra", "Aqua", "Vita", "Solar", "Medi", "Regio", "Inter", "Euro", "Pro", "Novum", "Hansa", "Rhein", "Elbe", "Main", "Neckar", "Alpen", "Ostsee", "Harz", "Isar", "Spree", "Weser"]
MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]


@cache
def lexicon() -> dict:
    return json.loads(FILE.read_text("utf-8"))


@cache
def test_streets() -> set[str]:
    return test_words()[1]


def held_back(name: str) -> bool:
    return zlib.crc32(name.encode()) % 10 == 0


@cache
def pool(kind: str, dev: bool) -> tuple[list[str], list[int]]:
    """Names from Wikipedia with their number, limited so that common names do not fill everything."""
    chosen = {n: min(c, 40) for n, c in lexicon()[kind].items() if held_back(n) == dev}
    names = sorted(chosen)
    total, sums = 0, []
    for n in names:
        total += chosen[n]
        sums.append(total)
    return names, sums


@cache
def foreign(locale: str, kind: str, dev: bool) -> list[str]:
    return [n for n in lexicon()["faker"][locale][kind] if held_back(n) == dev]


class TrainWorld(World):
    def __init__(self, rng: random.Random, lang: str = "de", dev: bool = False):
        self.dev = dev
        super().__init__(rng, lang)

    def __post_init__(self) -> None:  # no Faker here, it is slow
        self.fakers = {}

    def _name(self, kind: str, locale: str | None) -> str:
        if locale and (names := foreign(locale, kind, self.dev)):
            return self.rng.choice(names)
        names, sums = pool(kind, self.dev)
        return self.rng.choices(names, cum_weights=sums)[0]

    def _person(self) -> tuple[str, str]:
        r = self.rng.random
        locale = None
        if self.lang == "en":
            locale = self._pick("en_GB", "en_GB", "en_US", "en_US", "en_IN", None)
        elif r() < 0.4:
            locale = self._pick(*lexicon()["faker"])
        first, last = self._name("first", locale), self._name("last", locale)
        if r() < 0.08:
            first += self._pick("-", " ") + self._name("first", locale)
        if r() < 0.09:
            last += "-" + self._name("last", None)
        elif r() < 0.05 and " " not in last and self.lang == "de":
            last = self._pick("von ", "van ", "zu ", "von der ", "vom ", "de ", "van der ") + last
        return first, last

    def _town(self) -> str:
        return self._pick(*(BIG if self.rng.random() < 0.55 else lexicon()["towns"]))

    def _street(self) -> str:
        r = self.rng.random()
        if self.lang == "en":
            return f"{self._pick(*EN_STEMS)} {self._pick(*EN_ENDS)}"
        if r < 0.25:
            return self._pick(*FIXED).strip()
        if r < 0.65:
            end = self._pick(*ENDS)
            stem = self._pick(*STEMS)
            if stem.endswith("er") and stem[0] in "BDFKLMSU" and self.rng.random() < 0.8:
                return f"{stem} {end.capitalize()}"
            return stem + end
        last = self._name("last", None)
        if r < 0.8:
            return last.replace(" ", "-") + self._pick("straße", "str.", "weg", "gasse", "platz")
        first = self._name("first", None)
        return f"{first}-{last.replace(' ', '-')}-{self._pick('Straße', 'Str.', 'Weg', 'Platz', 'Allee')}"

    def _address(self) -> tuple[str, str]:
        street = self._street()
        while street.lower() in test_streets():
            street = self._street()
        if self.lang == "en":
            letters = "ABDEFGHJLNPRSTUWXY"
            code = (
                self._pick(*letters)
                + self._pick("", self._pick(*letters))
                + f"{self.rng.randint(1, 28)} {self.rng.randint(1, 9)}"
                + self._pick(*letters)
                + self._pick(*letters)
            )
            town = self._pick(*EN_TOWNS).replace("_", " ")
            flat = self._pick("", "", "", "", f"Flat {self.rng.randint(1, 40)}, ")
            return f"{flat}{self.rng.randint(1, 300)} {street}", f"{town}{self._pick(', ', ' ')}{code}"
        house = f"{self.rng.randint(1, 220)}{self._pick('', '', '', '', '', 'b', ' c', '-9', '/4', ' a')}"
        return f"{street} {house}", f"{self.rng.randint(1001, 99998):05d} {self._town()}"

    def _org(self) -> str:
        name = self._name("last", None)
        legal = self._pick(*LEGAL).replace("_", " ")
        trade = self._pick(*TRADES)
        if self.lang == "en":
            return self._pick(
                f"{name} Ltd", f"{name} & Sons", f"{name} {self._pick('Group', 'Partners')} plc",
                f"{self._pick(*EN_TOWNS).replace('_', ' ')} {self._pick('Housing', 'Trust', 'Insurance')}",
            )  # fmt: skip
        town = self._town()
        return self._pick(
            f"{trade} {name} {legal}", f"{name} {trade} {legal}", f"{name} {legal}",
            f"{name} & {self._name('last', None)} {legal}", f"{self._pick(*BRANDS)}{trade.lower()} {legal}",
            f"Stadtwerke {town}", f"Sparkasse {town}", f"{trade} {town} {legal}", f"Klinikum {town}",
            f"{self._pick(*BRANDS)} {trade}", f"Kanzlei {name}", f"Praxis {name}",
        )  # fmt: skip

    def _phone(self) -> str:
        r = self._number
        if self.lang == "en":
            return self._pick(
                f"+44 7{r(3)} {r(6)}", f"07{r(3)} {r(3)} {r(3)}", f"01{r(3)} {r(6)}",
                f"0{self.rng.randint(113, 191)} {r(3)} {r(4)}", f"+44 (0)20 {r(4)} {r(4)}",
            )  # fmt: skip
        area = str(self.rng.randint(201, 9999)).rstrip("0")
        mobile = self._pick("151", "152", "157", "162", "171", "172", "175", "179", "1577")
        return self._pick(
            f"0{area} {r(5)}", f"0{area} / {r(3)} {r(2)} {r(2)}", f"0{area}-{r(6)}", f"0{area} {r(3)}-{r(2)}",
            f"(0{area}) {r(3)} {r(3)}", f"+49 (0){area} {r(5)}", f"+49 {area} {r(3)} {r(3)}", f"+49{mobile}{r(7)}",
            f"0{mobile} {r(3)} {r(4)}", f"0{mobile}/{r(7)}", f"+49 {mobile} {r(8)}", f"0{mobile}{r(7)}",
        )  # fmt: skip

    def _birth(self) -> str:
        d, m, y = self.rng.randint(1, 28), self.rng.randint(1, 12), self.rng.randint(1925, 2024)
        if self.lang == "en":
            month = MONTHS_EN[m - 1]
            return self._pick(f"{d:02d}/{m:02d}/{y}", f"{d} {month} {y}", f"{month} {d}, {y}", f"{d}.{m}.{y}")
        return self._pick(
            f"{d:02d}.{m:02d}.{y}", f"{d:02d}.{m:02d}.{y}", f"{d}.{m}.{y}", f"{d:02d}. {MONTHS[m - 1]} {y}",
            f"{d:02d}.{m:02d}.{y % 100:02d}", f"{y}-{m:02d}-{d:02d}", f"{d}. {MONTHS[m - 1]} {y}",
        )  # fmt: skip

    def _tax_id(self) -> str:
        ten = str(self.rng.randint(1, 9)) + self._number(9)
        s = ten + str(_tax_check(ten))
        return self._pick(s, f"{s[:2]} {s[2:5]} {s[5:8]} {s[8:]}", f"{s[:3]} {s[3:6]} {s[6:9]} {s[9:]}")

    def _social(self) -> str:
        s = f"{self.rng.randint(10, 89)}{self.rng.randint(1, 28):02d}{self.rng.randint(1, 12):02d}"
        s += f"{self.rng.randint(0, 99):02d}{self._pick(*'ABCDEFGHIJKLMNOPRSTUVWZ')}{self._number(2)}"
        s += str(_social_check(s))
        return self._pick(s, f"{s[:2]} {s[2:8]} {s[8]} {s[9:]}", f"{s[:8]} {s[8:]}")

    def value(self, name: str, form: str) -> str:
        if name.startswith("PLATE"):
            letters = "ABCDEFGHJKLMNOPRSTUVWXYZ"

            def plate() -> str:
                a = "".join(self._pick(*letters) for _ in range(self.rng.randint(1, 3)))
                b = "".join(self._pick(*letters) for _ in range(self.rng.randint(1, 2)))
                n = self.rng.randint(1, 9999)
                if self.lang == "en":
                    return f"{(a + 'KX')[:2]}{self._number(2)} {(b + 'RTV')[:3]}"
                return self._pick(f"{a}-{b} {n}", f"{a} {b} {n}", f"{a}-{b}-{n}", f"{a}-{b} {n}E")

            return self._once(name, plate)
        return super().value(name, form)
