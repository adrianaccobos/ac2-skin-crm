"""Generate fictional AC² Skin sources, evaluation labels and an SQL Editor import."""

import csv
import json
import random
import unicodedata
from collections import Counter
from copy import deepcopy
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SEED = 20261211
AS_OF = date(2026, 12, 11)
PRICES = dict(zip((f"AC{i:03}" for i in range(1, 9)), (24, 28, 36, 34, 38, 32, 30, 18)))
FIRST_NAMES = (
    "Lucía", "María", "Ángela", "Sofía", "Carmen", "Inés", "Nuria", "Rocío",
    "Elena", "Claudia", "Marta", "Paula", "Nerea", "Aitana", "Lola", "Vera",
    "Celia", "Alba", "Irene", "Noelia", "Jimena", "Sara", "Valeria", "Laia",
    "Cristina", "Eva",
)
SURNAMES = (
    "Ríos Belda", "López Soria", "Pérez Moya", "Sáez Vidal", "Núñez Pardo",
    "Martín Lago", "García Soler", "Sanz Roig", "Díaz León", "Gil Aranda",
)
EVENT_NAMES = ("The Skin Prep Studio", "The Glow Lab", "Skin First Masterclass")
SKIN_QUIZZES = ("Dry", "Combination", "Oily", "Sensitive", "")
NAME_AND_CITY = ("full_name", "city")
FIELDS = {
    "online": ("raw_id", "order_id", *NAME_AND_CITY, "email", "phone",
               "ordered_at", "items", "amount_eur", "email_opt_in"),
    "store": ("raw_id", "ticket_id", *NAME_AND_CITY, "phone",
              "sold_at", "items", "amount_eur"),
    "events": ("raw_id", "registration_id", *NAME_AND_CITY, "email", "phone",
               "event_name", "attended_at", "sample_sku", "skin_quiz", "email_opt_in"),
}
ID_FIELD = {"online": "order_id", "store": "ticket_id", "events": "registration_id"}
TIME_FIELD = {"online": "ordered_at", "store": "sold_at", "events": "attended_at"}
PREFIX = {"online": "ON", "store": "ST", "events": "EV"}
DUPLICATES = {"online": 7, "store": 5, "events": 3}
EXPECTED_ROWS = {"online": 400, "store": 150, "events": 120}
PEOPLE_BY_SOURCE = {
    "online": tuple(range(1, 181)),
    "store": (*range(1, 61), *range(181, 221)),
    "events": (*range(1, 31), *range(61, 81), *range(181, 191), *range(221, 261)),
}
SECOND_EMAIL = {2, 3, 4, 12, 16, 19, 23, 26, 27, 28, 64, 67}
SHARED_EMAIL = {65, 66}
SHARED_PHONE = {50, 51}
SAME_NAME_CITY = {24, 25}


def ascii_text(value):
    return "".join(
        char for char in unicodedata.normalize("NFD", value)
        if unicodedata.category(char) != "Mn"
    )


def identity(person):
    name = f"{FIRST_NAMES[(person - 1) % 26]} {SURNAMES[(person - 1) // 26]}"
    if person in SAME_NAME_CITY:
        name = "Marina Cruz Navas"
        city = "Madrid"
    else:
        city = ("Madrid", "Madrid", "Madrid", "Alcalá de Henares", "Getafe",
                "Pozuelo de Alarcón", "Las Rozas", "Leganés")[person % 8]
    email = f"ac2.demo.{person:03}@example.invalid"
    phone = f"+447700900{person:03}"
    return name, city, email, phone


def add_row(sources, source, person, day, basket=None, sample=None, event_index=0):
    serial = len(sources[source]) + 1
    name, city, email, phone = identity(person)
    raw = {
        "raw_id": f"{PREFIX[source]}-ROW-{serial:04}",
        ID_FIELD[source]: f"{PREFIX[source]}-{serial:04}",
        "full_name": name,
        "city": city,
        "phone": phone,
        TIME_FIELD[source]: f"{day.isoformat()}T{(18 if source == 'events' else 16):02}:00:00Z",
    }
    if source != "store":
        raw["email"] = email
        raw["email_opt_in"] = ("yes" if person % 7 not in (0, 3) else "no")
        if (person + serial) % 19 == 0:
            raw["email_opt_in"] = ""
    if basket:
        raw["items"] = "|".join(f"{sku}:{quantity}" for sku, quantity in basket.items())
        raw["amount_eur"] = f"{sum(PRICES[sku]*quantity for sku, quantity in basket.items())}.00"
    if sample:
        raw.update(event_name=EVENT_NAMES[event_index % 3], sample_sku=sample,
                   skin_quiz=SKIN_QUIZZES[person % len(SKIN_QUIZZES)])
    row = {
        "raw": raw, "person": person, "day": day, "basket": basket or {},
        "sample": sample or "", "defects": set(), "duplicate_of_raw_id": "",
    }
    sources[source].append(row)
    return row


def seed_rows(rng):
    sources = {source: [] for source in FIELDS}
    first_samples = {}
    for index, person in enumerate(PEOPLE_BY_SOURCE["events"]):
        day = date(2026, 10, 8) + timedelta(days=index % 53)
        sample = tuple(PRICES)[(person + 4) % 8]
        if person == 260:
            day = date(2024, 10, 12)
        first_samples[person] = (day, sample)
        add_row(sources, "events", person, day, sample=sample, event_index=index)
    for index, person in enumerate(PEOPLE_BY_SOURCE["events"][1:18], start=1):
        day, sample = first_samples[person]
        row = add_row(sources, "events", person, day + timedelta(days=9),
                      sample=sample, event_index=index + 1)
        if person in (5, 9, 14):
            row["raw"]["email_opt_in"] = "no"
            row["defects"].add("later_explicit_opt_out")

    conversion_channel = {}
    for person in first_samples:
        if person in PEOPLE_BY_SOURCE["store"] and person % 4 == 1:
            conversion_channel[person] = "store"
        elif person in PEOPLE_BY_SOURCE["online"] and person % 4 == 2:
            conversion_channel[person] = "online"

    skus = tuple(PRICES)
    for source in ("online", "store"):
        for person in PEOPLE_BY_SOURCE[source]:
            day = date(2026, 7, 1) + timedelta(days=(person * 5) % 145)
            basket = {skus[(person + 1) % 8]: 1}
            if person in first_samples:
                sampled_at, sampled_sku = first_samples[person]
                day = sampled_at - timedelta(days=21)
                if conversion_channel.get(person) == source:
                    day = sampled_at + timedelta(days=7 + person % 9)
                    basket = {sampled_sku: 1}
                elif person in (7, 8, 11, 15, 20, 21, 22):
                    day = sampled_at + timedelta(days=4)
                    basket = {skus[(skus.index(sampled_sku) + 1) % 8]: 1}
            elif person % 8 == 0:
                day = date(2024, 7, 1) + timedelta(days=person % 91)
            elif person % 8 == 1:
                day = date(2025, 10, 1) + timedelta(days=person % 91)
            if day > AS_OF:
                day = first_samples[person][0] - timedelta(days=21)
                basket = {skus[(person + 1) % 8]: 1}
            add_row(sources, source, person, day, basket=basket)

        while len(sources[source]) < EXPECTED_ROWS[source] - DUPLICATES[source]:
            # Keep older purchases away from the test window after the October events.
            candidates = [i for i in PEOPLE_BY_SOURCE[source] if i % 8 not in (0, 1)]
            person = rng.choice(candidates)
            day = date(2025, 1, 1) + timedelta(days=rng.randrange(637))
            sku = rng.choice(skus)
            basket = {sku: 2 if rng.randrange(8) == 0 else 1}
            if rng.randrange(4) == 0:
                extra_sku = rng.choice([item for item in skus if item != sku])
                basket[extra_sku] = 1
            add_row(sources, source, person, day, basket=basket)
    return sources


def inject_defects(sources, rng):
    for source, rows in sources.items():
        for row in rows:
            person, raw, defects = row["person"], row["raw"], row["defects"]
            if person in SHARED_EMAIL and source != "store":
                raw["email"] = "ac2.demo.shared@example.invalid"
                defects.add("email_shared_by_distinct_people")
            if person in SHARED_PHONE:
                raw["phone"] = identity(50)[3]
                defects.add("phone_shared_by_distinct_people")
            if person in SAME_NAME_CITY:
                defects.add("name_and_city_shared_by_distinct_people")
                if source == "store":
                    raw["phone"] = ""
                    defects.add("phone_missing")
            if person in SECOND_EMAIL and source == "events":
                raw["email"] = f"ac2.demo.{person:03}.alt@example.invalid"
                defects.add("second_email_same_person")

        if source != "store":
            if source == "events":
                for person in (17, 18, 252, 253, 254, 255, 256, 257, 258, 259, 260):
                    for row in rows:
                        if row["person"] == person:
                            row["raw"].update(email="", phone="")
                            row["defects"].update({"email_missing", "phone_missing"})
            candidates = [
                row for row in rows
                if row["person"] not in SECOND_EMAIL | SHARED_EMAIL | SAME_NAME_CITY
                and row["person"] > 30 and row["raw"]["email"]
            ]
            rng.shuffle(candidates)
            missing_needed = (18 if source == "online" else 15) - sum(
                "email_missing" in row["defects"] for row in rows
            )
            for row in candidates[:missing_needed]:
                row["raw"]["email"] = ""
                row["defects"].add("email_missing")
            for row in candidates[missing_needed:missing_needed + (7 if source == "online" else 3)]:
                row["raw"]["email"] = f"ac2.demo.{row['person']:03}.example.invalid"
                row["defects"].add("email_invalid")
            for row in rng.sample([row for row in rows if "@" in row["raw"]["email"]], 32 if source == "online" else 24):
                row["raw"]["email"] = " " + row["raw"]["email"].upper() + "  "
                row["defects"].add("email_case_and_spaces")

        candidates = [row for row in rows if row["raw"]["phone"] and row["person"] >= 35]
        rng.shuffle(candidates)
        misfiled_count = {"online": 3, "store": 4, "events": 1}[source]
        for row in candidates[:misfiled_count]:
            row["raw"].update(full_name=row["raw"]["phone"], phone="")
            row["defects"].update({"phone_in_name_field", "phone_missing"})
        for row in candidates[misfiled_count:misfiled_count + 3]:
            row["raw"]["phone"] = "unknown"
            row["defects"].add("phone_invalid")
        for index, row in enumerate(candidates[misfiled_count + 3:misfiled_count + 33]):
            digits = row["raw"]["phone"].removeprefix("+44")
            row["raw"]["phone"] = (
                f"0044 {digits[:4]} {digits[4:]}" if index % 2 == 0
                else f"0{digits[:4]}-{digits[4:]}"
            )
            row["defects"].add("phone_format_variant")

        for row in rng.sample([r for r in rows if "phone_in_name_field" not in r["defects"]], 28):
            row["raw"]["full_name"] = "  " + ascii_text(row["raw"]["full_name"]).upper() + " "
            row["raw"]["city"] = ascii_text(row["raw"]["city"]).lower() + " "
            row["defects"].add("name_and_city_format_variant")
        for row in rng.sample(rows, 22):
            row["raw"][TIME_FIELD[source]] = row["day"].strftime("%d/%m/%Y")
            row["defects"].add("date_dd_mm_yyyy")
        for row in rng.sample([r for r in rows if "date_dd_mm_yyyy" not in r["defects"]], 8):
            row["raw"][TIME_FIELD[source]] = row["day"].isoformat()
            row["defects"].add("date_iso_without_time")
        if source != "events":
            for row in rng.sample(rows, 10):
                row["raw"]["amount_eur"] = row["raw"]["amount_eur"].replace(".", ",") + " €"
                row["defects"].add("amount_format_variant")

        clean_rows = [r for r in rows if not r["defects"] and r["person"] > 30]
        for row in rng.sample(clean_rows, DUPLICATES[source]):
            copy = deepcopy(row)
            copy["duplicate_of_raw_id"] = row["raw"]["raw_id"]
            copy["raw"]["raw_id"] = f"{PREFIX[source]}-ROW-{len(rows) + 1:04}"
            copy["defects"].add("duplicate_transaction")
            rows.append(copy)
        rng.shuffle(rows)


def expected_conversion(unique_rows):
    """Report one observation per recipient, from the first sampled product."""
    samples = {}
    purchases = {}
    for source, rows in unique_rows.items():
        for row in sorted(rows, key=lambda value: value["day"]):
            if source == "events":
                samples.setdefault(row["person"], (row["day"], row["sample"]))
            else:
                purchases.setdefault(row["person"], []).append(row)
    truth = []
    for person, (start, sku) in sorted(samples.items()):
        end = start + timedelta(days=30)
        candidates = [r for r in purchases.get(person, ()) if start < r["day"] <= end]
        same_sku = sorted((r for r in candidates if sku in r["basket"]), key=lambda r: r["day"])
        truth.append({
            "synthetic_person_id": f"P{person:03}",
            "first_sample_date": start.isoformat(),
            "sample_sku": sku,
            "full_30_day_followup": AS_OF >= end,
            "converted_30d": bool(same_sku),
            "other_product_only_30d": bool(candidates) and not same_sku,
            "first_conversion_ref": (
                same_sku[0]["raw"].get("order_id", same_sku[0]["raw"].get("ticket_id"))
                if same_sku else ""
            ),
        })
    return truth


def write_csv(path, fields, rows):
    with path.open("w", encoding="utf-8", newline="") as file:
        output = csv.DictWriter(file, fieldnames=fields, lineterminator="\n")
        output.writeheader()
        output.writerows(rows)


def sql_quote(value):
    return "'" + value.replace("'", "''") + "'"


def build_import(sources):
    sql = [
        "-- AC² Skin synthetic source data. Generated by scripts/generate_synthetic_data.py.",
        "-- Run once after schema.sql. Safe to rerun with the same files.",
        "begin;",
        "set local standard_conforming_strings = on;",
    ]
    for source, rows in sources.items():
        table = f"public.source_{source}"
        staged = f"staged_{source}"
        fields = FIELDS[source]
        column_list = ", ".join(fields)
        sql.extend([
            "",
            f"create temporary table {staged} (like {table}) on commit drop;",
            f"insert into {staged} ({column_list}) values",
            ",\n".join(
                "  (" + ", ".join(sql_quote(row["raw"][field]) for field in fields) + ")"
                for row in rows
            ) + ";",
            f"insert into {table} ({column_list})",
            f"select {column_list} from {staged} on conflict (raw_id) do nothing;",
            "do $$ begin",
            f"  if exists (select 1 from {staged} s left join {table} t using (raw_id)",
            "             where to_jsonb(s) is distinct from to_jsonb(t)) then",
            f"    raise exception 'Conflicting raw IDs in {table}';",
            "  end if;",
            "end $$;",
        ])
    sql.extend([
        "", "commit;", "",
        "select (select count(*) from public.source_online) as online_rows,",
        "       (select count(*) from public.source_store) as store_rows,",
        "       (select count(*) from public.source_events) as event_rows;",
    ])
    return "\n".join(sql) + "\n"


def main():
    rng = random.Random(SEED)
    sources = seed_rows(rng)
    inject_defects(sources, rng)
    unique_rows = {
        source: [row for row in rows if not row["duplicate_of_raw_id"]]
        for source, rows in sources.items()
    }
    truth = expected_conversion(unique_rows)
    completed = [row for row in truth if row["full_30_day_followup"]]
    linked_sources = Counter(person for people in PEOPLE_BY_SOURCE.values() for person in people)
    defect_counts = {
        source: dict(sorted(Counter(defect for row in rows for defect in row["defects"]).items()))
        for source, rows in sources.items()
    }

    (ROOT / "data").mkdir(exist_ok=True)
    (ROOT / "supabase" / "seeds").mkdir(parents=True, exist_ok=True)
    row_truth = []
    for source, rows in sources.items():
        assert len(rows) == EXPECTED_ROWS[source]
        assert len({r["raw"]["raw_id"] for r in rows}) == len(rows)
        assert len({r["raw"][ID_FIELD[source]] for r in rows}) == len(rows) - DUPLICATES[source]
        write_csv(ROOT / "data" / f"source_{source}.csv", FIELDS[source], (r["raw"] for r in rows))
        row_truth.extend({
            "source": source, "raw_id": row["raw"]["raw_id"],
            "transaction_id": row["raw"][ID_FIELD[source]],
            "synthetic_person_id": f"P{row['person']:03}",
            "duplicate_of_raw_id": row["duplicate_of_raw_id"],
            "original_date": row["day"].isoformat(),
            "injected_conditions": "|".join(sorted(row["defects"])),
        } for row in sorted(rows, key=lambda r: r["raw"]["raw_id"]))
    write_csv(ROOT / "data" / "ground_truth_rows.csv", tuple(row_truth[0]), row_truth)
    write_csv(ROOT / "data" / "ground_truth_conversion.csv", tuple(truth[0]), truth)
    summary = {
        "seed": SEED,
        "analysis_date": AS_OF.isoformat(),
        "rows_by_source": EXPECTED_ROWS,
        "distinct_transactions_by_source": {s: len(rows) for s, rows in unique_rows.items()},
        "distinct_people": len(linked_sources),
        "people_in_multiple_sources": sum(count >= 2 for count in linked_sources.values()),
        "people_in_all_three_sources": sum(count == 3 for count in linked_sources.values()),
        "people_with_second_event_email": len(SECOND_EMAIL),
        "duplicated_rows_by_source": DUPLICATES,
        "defect_rows_by_source": defect_counts,
        "of_eligible_first_sample_recipients": {
            "recipients_with_30_days_followup": len(completed),
            "converted_on_sampled_sku": sum(r["converted_30d"] for r in completed),
            "purchased_another_product_only": sum(r["other_product_only_30d"] for r in completed),
        },
        "intentional_identity_cases": {
            "shared_email_distinct_people": ["P065", "P066"],
            "shared_phone_distinct_people": ["P050", "P051"],
            "same_name_and_city_distinct_people": ["P024", "P025"],
            "second_email_same_person": [f"P{i:03}" for i in sorted(SECOND_EMAIL)],
            "three_sources_conversion_example": "P001",
        },
    }
    (ROOT / "data" / "ground_truth_summary.json").write_text(
        json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    (ROOT / "supabase" / "seeds" / "01_synthetic_sources.sql").write_text(
        build_import(sources), encoding="utf-8"
    )
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
