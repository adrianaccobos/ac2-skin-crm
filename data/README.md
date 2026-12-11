# AC² Skin synthetic data

The three source files simulate buying online, buying in the Madrid store and receiving samples at events. The dataset uses a fixed random seed of 20261211 and an analysis date of 11 December 2026.

| Source file | Raw rows | Unique transactions |
| --- | ---: | ---: |
| `source_online.csv` | 400 | 393 |
| `source_store.csv` | 150 | 145 |
| `source_events.csv` | 120 | 117 |
| **Total** | **670** | **655** |

The 670 rows represent 260 fictional people. Of those, 90 appear in at least two channels and 30 appear in all three. The email domain `example.invalid` is used for testing. Phone numbers use the [Ofcom fictional mobile range](https://www.ofcom.org.uk/phones-and-broadband/phone-numbers/numbers-for-drama). No messages or calls should be sent.

## Data quality cases

| Condition | Online | Store | Events |
| --- | ---: | ---: | ---: |
| Duplicate transactions with identical original fields | 7 | 5 | 3 |
| Blank email | 18 | — | 15 |
| Invalid email | 7 | — | 3 |
| Email case and extra spaces | 32 | — | 24 |
| Phone in the name field | 3 | 4 | 1 |
| Invalid phone | 3 | 3 | 3 |
| Alternative phone formatting | 30 | 30 | 30 |
| Name and city formatting variations | 28 | 28 | 28 |
| Dates written as DD/MM/YYYY | 22 | 22 | 22 |
| ISO date without time | 8 | 8 | 8 |
| Comma decimal and euro sign | 10 | 10 | — |
| Second email for the same person | — | — | 17 rows for 12 people |

A dash means the field or condition does not apply to that source. One row can contain several conditions. The store does not collect email addresses or email consent. Every raw row has its own `raw_id`, including duplicate transactions. Use the channel and transaction ID to deduplicate purchases and event visits.

- `ground_truth_summary.json` contains all condition counts and specific identity cases.
- `ground_truth_rows.csv` lists the true fictional person and injected conditions for every row. Keep these labels out of the matching algorithm.
- `ground_truth_conversion.csv` records outcomes for the first sampled product of each recipient. Among 71 people with at least 30 days of follow-up, 19 purchased that SKU within 30 days. Five bought only a different product during that period. These are counts from the known synthetic identities. The CRM may exclude unresolved rows from its operational figures.

## File conventions

All three source files are UTF-8. A purchase basket uses `SKU:quantity` values separated by `|`, for example `AC001:1|AC006:2`. The amount is the total basket price. The consent values are `yes`, `no` and blank. A blank records no decision. The event file gives a sampled SKU separately from the skin quiz.

## Reproduce the import

From the repository root, `python3 scripts/generate_synthetic_data.py` regenerates the CSVs, evaluation files and SQL import. Then run `supabase/seeds/01_synthetic_sources.sql` once in the Supabase SQL Editor after applying `supabase/schema.sql`. The final query should display `400 | 150 | 120` in a fresh project. Running the same import again keeps the existing rows. If an existing raw ID contains different data, the import fails and rolls back.
