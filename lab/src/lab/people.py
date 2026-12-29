"""Made-up people and their data. Nothing here belongs to a real person on purpose."""

import random
import re
import unicodedata
from dataclasses import dataclass, field

from faker import Faker

LOCALES = {
    "de": [
        ("de_DE", 62),
        ("tr_TR", 9),
        ("pl_PL", 7),
        ("it_IT", 4),
        ("hr_HR", 4),
        ("vi_VN", 3),
        ("fr_FR", 3),
        ("es_ES", 3),
        ("ro_RO", 3),
        ("en_IN", 2),
    ],
    "en": [("en_GB", 45), ("en_US", 30), ("en_IN", 10), ("de_DE", 8), ("pl_PL", 7)],
}
STREETS = [
    "Hauptstraße",
    "Bahnhofstraße",
    "Gartenweg",
    "Lindenallee",
    "Goethestraße",
    "Schillerplatz",
    "Am_Mühlbach",
    "An_der_Alten_Post",
    "Rosenweg",
    "Kirchgasse",
    "Bergstraße",
    "Zum_Sportplatz",
    "Friedrich-Ebert-Straße",
    "Unter_den_Eichen",
    "Karl-Marx-Allee",
    "Ringstr.",
    "Dorfstr.",
    "Marktplatz",
    "Wiesengrund",
    "Im_Winkel",
    "Straße_des_17._Juni",
    "Kaiserdamm",
    "Fuhlsbüttler_Str.",
    "Äußere_Laufer_Gasse",
    "Nordring",
    "Hafenkai",
]
CITIES = [
    "Berlin",
    "Hamburg",
    "München",
    "Köln",
    "Leipzig",
    "Dresden",
    "Bremen",
    "Essen",
    "Stuttgart",
    "Nürnberg",
    "Halle_(Saale)",
    "Frankfurt_am_Main",
    "Freiburg_im_Breisgau",
    "Bad_Homburg",
    "Castrop-Rauxel",
    "Oldenburg",
    "Görlitz",
    "Trier",
    "Mülheim_an_der_Ruhr",
    "Garmisch-Partenkirchen",
    "Wanne-Eickel",
    "Sankt_Augustin",
    "Ulm",
    "Hof",
    "Essen",
    "Plön",
]
MONTHS = [
    "Januar",
    "Februar",
    "März",
    "April",
    "Mai",
    "Juni",
    "Juli",
    "August",
    "September",
    "Oktober",
    "November",
    "Dezember",
]
PLATES = [
    "B",
    "HH",
    "M",
    "K",
    "L",
    "DD",
    "HB",
    "E",
    "S",
    "N",
    "HAL",
    "F",
    "FR",
    "HG",
    "CAS",
    "OL",
    "GR",
    "TR",
    "ULM",
    "HO",
    "PLÖ",
]


def _digits(text: str) -> str:
    return re.sub(r"\s", "", text).upper()


def iban_ok(text: str) -> bool:
    s = _digits(text)
    return int("".join(str(int(c, 36)) for c in s[4:] + s[:4])) % 97 == 1


def _tax_check(ten: str) -> int:
    product = 10
    for c in ten:
        total = (int(c) + product) % 10 or 10
        product = total * 2 % 11
    return (11 - product) % 10


def tax_id_ok(text: str) -> bool:
    s = _digits(text)
    return len(s) == 11 and s[0] != "0" and _tax_check(s[:10]) == int(s[10])


def _social_check(eleven: str) -> int:
    letter = f"{ord(eleven[8]) - 64:02d}"
    digits = eleven[:8] + letter + eleven[9:]
    return (
        sum(
            sum(divmod(int(d) * f, 10))
            for d, f in zip(digits, (2, 1, 2, 5, 7, 1, 2, 1, 2, 1, 2, 1), strict=True)
        )
        % 10
    )


def social_insurance_ok(text: str) -> bool:
    s = _digits(text)
    return bool(re.fullmatch(r"\d{8}[A-Z]\d{3}", s)) and _social_check(s[:11]) == int(s[11])


def _ascii(name: str) -> str:
    for a, b in (
        ("ä", "ae"),
        ("ö", "oe"),
        ("ü", "ue"),
        ("ß", "ss"),
        ("ı", "i"),
        ("ł", "l"),
        ("đ", "d"),
    ):
        name = name.replace(a, b)
    name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", name)


@dataclass
class World:
    """Everything that belongs to one document. The same key always gives the same value."""

    rng: random.Random
    lang: str = "de"
    cache: dict = field(default_factory=dict)

    def __post_init__(self) -> None:
        self.fakers = {}
        for locale, _ in LOCALES[self.lang]:
            self.fakers[locale] = Faker(locale)
            self.fakers[locale].seed_instance(self.rng.random())

    def _pick(self, *options):
        return self.rng.choice(options)

    def _number(self, count: int) -> str:
        return "".join(str(self.rng.randrange(10)) for _ in range(count))

    def _once(self, key: str, make):
        if key not in self.cache:
            self.cache[key] = make()
        return self.cache[key]

    def _person(self) -> tuple[str, str]:
        locales, weights = zip(*LOCALES[self.lang], strict=True)
        fake = self.fakers[self.rng.choices(locales, weights)[0]]
        first, last = fake.first_name(), fake.last_name()
        if self.rng.random() < 0.08:
            first += self._pick("-", " ") + fake.first_name()
        if self.rng.random() < 0.08:
            last += "-" + self.fakers[locales[0]].last_name()
        elif self.rng.random() < 0.04 and self.lang == "de":
            last = self._pick("von ", "van ", "zu ", "von der ") + last
        return first, last

    def _address(self) -> tuple[str, str]:
        if self.lang == "en":
            fake = self.fakers["en_GB"]
            return (
                f"{self.rng.randint(1, 240)} {fake.street_name()}",
                f"{fake.city()}{self._pick(', ', ' ')}{fake.postcode()}",
            )
        street = (
            self._pick(*STREETS).replace("_", " ")
            if self.rng.random() < 0.6
            else self.fakers["de_DE"].street_name()
        )
        house = f"{self.rng.randint(1, 180)}{self._pick('', '', '', '', 'a', ' b', '-7', '/2')}"
        code = f"{self.rng.randint(1001, 99998):05d}"
        return f"{street} {house}", f"{code} {self._pick(*CITIES).replace('_', ' ')}"

    def _phone(self) -> str:
        r = self._number
        if self.lang == "en":
            return self._pick(f"+44 7{r(3)} {r(6)}", f"07{r(3)} {r(6)}", f"020 {r(4)} {r(4)}")
        area = self._pick("30", "40", "89", "221", "341", "3581", "6172", "4522")
        mobile = self._pick("151", "160", "170", "176", "1590")
        return self._pick(
            f"0{area} {r(3)} {r(4)}",
            f"0{area}/{r(6)}",
            f"(0{area}) {r(5)}-{r(2)}",
            f"+49 {area} {r(7)}",
            f"0{mobile} {r(7)}",
            f"+49 {mobile} {r(3)} {r(2)} {r(2)}",
            f"0049 {mobile} {r(8)}",
            f"0{mobile}-{r(8)}",
        )

    def _iban(self) -> str:
        country, length = ("DE", 18) if self.lang == "de" else ("GB", 14)
        body = self._number(length) if country == "DE" else "NWBK" + self._number(length)
        check = 98 - int("".join(str(int(c, 36)) for c in body + country + "00")) % 97
        plain = f"{country}{check:02d}{body}"
        if self.rng.random() < 0.25:
            return plain
        return " ".join(plain[i : i + 4] for i in range(0, len(plain), 4))

    def _birth(self) -> str:
        d, m, y = self.rng.randint(1, 28), self.rng.randint(1, 12), self.rng.randint(1938, 2016)
        if self.lang == "en":
            month = self.fakers["en_GB"].month_name()
            return self._pick(f"{d:02d}/{m:02d}/{y}", f"{d} {month} {y}", f"{y}-{m:02d}-{d:02d}")
        numeric = f"{d:02d}.{m:02d}.{y}"
        return self._pick(numeric, numeric, f"{d}. {MONTHS[m - 1]} {y}", f"{d}.{m}.{y % 100:02d}")

    def _tax_id(self) -> str:
        ten = str(self.rng.randint(1, 9)) + self._number(9)
        s = ten + str(_tax_check(ten))
        return self._pick(s, f"{s[:2]} {s[2:5]} {s[5:8]} {s[8:]}")

    def _social(self) -> str:
        day, month = self.rng.randint(1, 28), self.rng.randint(1, 12)
        s = (
            f"{self.rng.randint(10, 89)}{day:02d}{month:02d}{self.rng.randint(40, 99)}"
            f"{self._pick(*'ABDEFGHKLMNPRSTW')}{self._number(2)}"
        )
        s += str(_social_check(s))
        return self._pick(s, f"{s[:2]} {s[2:8]} {s[8]} {s[9:]}")

    def _org(self) -> str:
        if self.lang == "en":
            return self.fakers["en_GB"].company()
        return (
            self.fakers["de_DE"].company()
            if self.rng.random() < 0.5
            else self._pick(
                "Nordlicht Energie GmbH",
                "Hausverwaltung Seeblick",
                "Volksbank Mittelland eG",
                "Praxisgemeinschaft am Markt",
                "Stadtwerke Lindental",
                "Kanzlei am Domplatz",
                "Autohaus Rheintal KG",
                "Pflegedienst Sonnenschein",
            )
        )

    def value(self, name: str, form: str) -> str:
        """`name` is a key like P1 or IBAN2, `form` a variant like last or street."""
        kind, number = re.fullmatch(r"([A-Z]+)(\d+)", name).groups()
        if kind == "P":
            first, last = self._once(name, self._person)
            if form == "gen":
                return last + ("’" if last[-1] in "sßxz" else "’s" if self.lang == "en" else "s")
            return {
                "": f"{first} {last}",
                "first": first,
                "last": last,
                "rev": f"{last}, {first}",
                "init": f"{first[0]}. {last}",
                "caps": f"{first} {last}".upper(),
            }[form]
        if kind == "A":
            street, city = self._once(name, self._address)
            return {"": f"{street}, {city}", "street": street, "city": city}[form]
        if kind == "EMAIL":

            def email() -> str:
                first, last = (
                    _ascii(x.lower()) or "info" for x in self._once(f"P{number}", self._person)
                )
                user = self._pick(
                    f"{first}.{last}",
                    f"{first[0]}.{last}",
                    f"{first}_{last}",
                    f"{last}{self._number(2)}",
                    f"{first}{self.rng.randint(60, 99)}",
                )
                # Reserved names, so that no real mailbox can be hit by chance.
                return f"{user}@{self._pick('example.com', 'example.org', 'post.example')}"

            return self._once(name, email)
        make = {
            "PHONE": self._phone,
            "IBAN": self._iban,
            "DOB": self._birth,
            "TAXID": self._tax_id,
            "SVNR": self._social,
            "ORG": self._org,
            "PLATE": lambda: (
                f"{self._pick(*PLATES)}-{self._pick('AB', 'XK', 'M', 'TR', 'LS')} "
                f"{self.rng.randint(1, 9999)}"
            ),
            "IDNO": lambda: (
                self._pick("L", "C", "T")
                + "".join(self._pick(*"0123456789CFGHJKLMNPRTVWXYZ") for _ in range(8))
            ),
        }[kind]
        return self._once(name, make)
