"""Asks an AI model for document templates with fields instead of personal data.

Usage: uv run python -m lab.write_templates <test|train> <model> <copies per kind>
Costs a few cents. Finished templates are kept, so it can be run again after an error.
"""

import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import httpx

from .documents import BadTemplate, check

THINKERS = {"mistralai/mistral-5-flash"}  # models that refuse to answer without thinking
LAB = Path(__file__).resolve().parents[2]
TEST_KINDS = {
    "de": [
        "Mietvertrag für eine Wohnung",
        "Arbeitsvertrag",
        "Kündigung eines Mitarbeiters",
        "tabellarischer Lebenslauf mit zwei Referenzpersonen",
        "Rechnung eines Handwerkers",
        "Arztbrief an einen Hausarzt",
        "Bescheid einer Krankenkasse",
        "Protokoll einer Eigentümerversammlung",
        "E-Mail-Verlauf mit drei Antworten",
        "Mahnschreiben eines Anwalts",
        "Unfallbericht für die Versicherung",
        "Steuerbescheid",
        "Arbeitszeugnis",
        "Antrag auf Elterngeld als Formular mit Feldern",
        "Beschwerdebrief eines Mieters",
        "Kaufvertrag für ein gebrauchtes Auto",
        "Vollmacht",
        "Zeugenaussage bei der Polizei",
        "Gutachten eines Sachverständigen",
        "Einladung zum Elternabend mit Kontaktliste",
        "Bestellbestätigung eines Onlinehändlers",
        "Pflegebericht",
        "Testament",
        "Gesprächsnotiz aus der Personalabteilung",
    ],
    "en": [
        "tenancy agreement",
        "job application letter",
        "invoice from a freelancer",
        "medical referral letter",
        "email thread with three replies",
        "witness statement",
        "employment reference",
        "minutes of a club meeting",
    ],
}
RULES = """Write one realistic {language} document: {kind}. Variant {n}: choose an unusual but believable situation.
Length: 180 to 380 words. Plain text with line breaks as on paper, no Markdown, no explanation.

Never write personal data yourself. Use these fields instead (numbers tell people apart; the same number is the same person):
[[P1]] full name, [[P1.last]] surname, [[P1.first]] first name, [[P1.gen]] surname in the genitive ("{genitive}"), [[P1.rev]] "surname, first name", [[P1.init]] "J. Surname", [[P1.caps]] name in capitals
[[A1]] full address in one line, or [[A1.street]] and [[A1.city]] on separate lines (city includes the postcode)
[[EMAIL1]] [[PHONE1]] [[IBAN1]] [[DOB1]] date of birth{german}[[IDNO1]] identity card number, [[PLATE1]] number plate, [[ORG1]] company name

Rules:
- Use 2 to 5 different people and between 8 and 22 fields, only where such data would really stand in this kind of document.
- Mention people in running text too, not only in the header: for example by surname, by first name, in the genitive.
- Write out all other details normally: amounts, contract dates, case numbers, room numbers, laws, job titles, places in general.
- No field may stand inside another word. Never write a real or invented name, street, email or phone number yourself, not even for offices, doctors or witnesses."""

# Training documents vary more in length and form than the test documents.
STYLES = [
    "",
    "\n- This one is short: 60 to 140 words, with 4 to 10 fields.",
    "\n- This one is mostly running text in long sentences, with people named by surname only, by first name only and in the genitive, without Herr or Frau.",
    "\n- This one is mostly lists, tables made of spaces, or lines like \"Name: ...\", with several people as \"surname, first name\" or in capitals.",
    "\n- This one has many harmless capitalised nouns, technical terms, case numbers, amounts, dates and place names between the fields.",
    "\n- This one is informal and has greetings and signatures; people are often called by first name or surname alone.",
]


def key() -> str:
    for line in (LAB.parent / ".env").read_text("utf-8").splitlines():
        if line.startswith("OPENROUTER_API_KEY="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("OPENROUTER_API_KEY is missing in .env")


def ask(
    client: httpx.Client, model: str, lang: str, kind: str, n: int, training: bool = False
) -> tuple[dict, float]:
    german = lang == "de"
    prompt = RULES.format(
        language="German" if german else "British English",
        kind=kind,
        n=n,
        genitive="Bergers" if german else "Berger's",
        german=", [[TAXID1]] Steuer-ID, [[SVNR1]] Sozialversicherungsnummer, " if german else ", ",
    )
    if training:
        prompt += STYLES[(n - 1) % len(STYLES)]
    cost, why = 0.0, ""
    for _ in range(4):
        reply = client.post(
            "/chat/completions",
            json={
                "model": model,
                "temperature": 0.9,
                "max_tokens": 6000 if model in THINKERS else 2500,
                "reasoning": {"effort": "low"} if model in THINKERS else {"enabled": False},
                "messages": [{"role": "user", "content": prompt + why}],
            },
        )
        reply.raise_for_status()
        body = reply.json()
        cost += body.get("usage", {}).get("cost") or 0
        text = (body["choices"][0]["message"]["content"] or "").strip().strip("`").strip()
        text = re.sub(r"[ \t]+\n", "\n", text)
        try:
            check(text)
            return {
                "id": f"{lang}-{re.sub(r'[^a-z]+', '-', kind.lower())[:28].strip('-')}-{n}",
                "lang": lang,
                "kind": kind,
                "model": model,
                "template": text,
            }, cost
        except BadTemplate as error:
            why = f"\n\nYour last answer broke a rule ({error}). Write the document again."
    return {}, cost


def main() -> None:
    target, model, copies = sys.argv[1], sys.argv[2], int(sys.argv[3])
    if target == "test":
        kinds = TEST_KINDS
    else:
        from .train_kinds import KINDS as kinds
    # One file per writer, so that several can work at the same time.
    file = "templates.jsonl" if target == "test" else model.split("/")[-1] + ".jsonl"
    path = LAB / ("testset" if target == "test" else "trainset") / file
    path.parent.mkdir(exist_ok=True)
    lines = path.read_text("utf-8").splitlines() if path.exists() else []
    have = {(d["kind"], d["model"], d["id"].rsplit("-", 1)[1]) for d in map(json.loads, lines)}
    jobs = [
        (lang, kind, n)
        for lang, names in kinds.items()
        for kind in names
        for n in range(1, copies + 1)
        if (kind, model, str(n)) not in have
    ]
    total = failed = 0
    base = os.environ.get("OPENROUTER_URL", "https://openrouter.ai/api/v1")
    with (
        httpx.Client(
            base_url=base, timeout=90, headers={"Authorization": f"Bearer {key()}"}
        ) as client,
        ThreadPoolExecutor(24) as pool,
        path.open("a", encoding="utf-8", newline="\n") as out,
    ):

        def run(job):
            try:
                return ask(client, model, *job, training=target != "test")
            except (httpx.HTTPError, KeyError, ValueError) as error:
                return {"error": f"{type(error).__name__}"}, 0.0

        for template, cost in pool.map(run, jobs):
            total += cost
            if "template" in template:
                out.write(json.dumps(template, ensure_ascii=False) + "\n")
                out.flush()
            else:
                failed += 1
    print(f"{len(jobs) - failed} new templates, {failed} failed, ${total:.4f}")


if __name__ == "__main__":
    main()
