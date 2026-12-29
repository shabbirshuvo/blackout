import random
import re

from lab.people import World, iban_ok, social_insurance_ok, tax_id_ok


def test_numbers_have_valid_check_digits():
    world = World(random.Random(1))
    for i in range(200):
        assert iban_ok(world.value(f"IBAN{i}", ""))
        assert tax_id_ok(world.value(f"TAXID{i}", ""))
        assert social_insurance_ok(world.value(f"SVNR{i}", ""))


def test_known_examples():
    assert iban_ok("DE89 3704 0044 0532 0130 00")
    assert not iban_ok("DE89 3704 0044 0532 0130 01")
    assert tax_id_ok("86 095 742 719")
    assert not tax_id_ok("86 095 742 718")
    assert social_insurance_ok("15 070649 C 103")
    assert not social_insurance_ok("15 070649 C 104")


def test_one_person_stays_the_same_in_all_forms():
    world = World(random.Random(3))
    full, last = world.value("P1", ""), world.value("P1", "last")
    assert full.endswith(last)
    assert world.value("P1", "") == full
    assert world.value("P1", "gen").startswith(last)
    assert world.value("P2", "") != full


def test_email_and_birth_date_look_real():
    world = World(random.Random(5))
    assert re.fullmatch(r"[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]+", world.value("EMAIL1", ""))
    assert re.search(r"\d{4}|\d\d$", world.value("DOB1", ""))
