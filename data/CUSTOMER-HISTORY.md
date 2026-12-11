# Customer history

The history connects each resolved contact to their purchases, event visits, samples and email decisions. It reads the links already saved by identity resolution and verifies that the source tables still match the three CSV files.

| Measure | Count |
| --- | ---: |
| Online purchases | 389 |
| Store purchases | 123 |
| Event visits | 111 |
| **Interactions** | **623** |
| Samples | 111 |
| Explicit email decisions | 441 |

The import leaves 32 unresolved rows outside contact histories. The remaining 638 linked rows produce 623 interactions once the 15 repeated transactions are counted once. Items retain the catalogue SKU and quantity. The synthetic receipts use catalogue prices and the import checks each basket against its total.

## Email consent

A decision is recorded for the specific normalised address when the source explicitly says yes or no. The latest recorded UTC day for that address wins. If that day contains conflicting decisions, opt-out wins. An unresolved identity review takes priority over an opt-in and blocks email eligibility. The consent view is available only to the backend role.

| Effective status | Contacts |
| --- | ---: |
| Opted in | 131 |
| Opted out | 56 |
| Needs identity review | 21 |
| No usable email | 48 |
| Consent unknown | 3 |
| **Total** | **259** |

All addresses and activity are fictional. The CRM uses consent for segment eligibility and does not send communications.

## Lifecycle

Lifecycle is measured on 11 December 2026. A prospect has no recorded purchase. A customer has one purchase and their latest purchase is within 180 days. A repeat customer has multiple purchases and their latest purchase is within 180 days. Customers whose latest purchase is older are lapsed.

## Demonstration contact

The three-channel contact associated with ON-0001, EV-0001 and ST-0001 bought Dew Drops online for €36 on 17 September, received a Skin Prep Veil sample on 8 October and bought Skin Prep Veil in store for €32 on 16 October. The last purchase is a same-product conversion eight days after the sample.

## Reproduce

Run `node scripts/build-history-sql.mjs` from the repository root. Apply the generated `supabase/seeds/03_build_customer_history.sql` in the SQL Editor after the raw import and identity resolution. Applying the same import twice keeps the interaction and consent counts stable.
