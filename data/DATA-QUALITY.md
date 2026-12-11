# Data quality

The CRM reads all six figures from the `crm_data_quality` SQL view. These are the expected values for the fictional dataset. Contact metrics use the 259 active CRM profiles. Source-row metrics use all 670 original online, store and event rows.

| Metric | Count | Share |
| --- | ---: | ---: |
| Usable email | 209 / 259 | 80.7% |
| Email consent | 131 / 259 | 50.6% |
| Duplicate source rows found and merged in customer history | 15 / 670 | 2.2% |
| Unresolved source rows | 32 / 670 | 4.8% |
| No activity in 24 months | 21 / 259 | 8.1% |
| No reachable campaign channel | 128 / 259 | 49.4% |

- **Usable email.** The contact has a normalised email address. Consent is measured separately.
- **Email consent.** The canonical email has effective opt-in after applying the latest-decision and identity-review rules.
- **Duplicate records.** Repeated transaction or registration references within the same source count as extra rows found. An extra row counts as merged when it links to the same contact as the single interaction retained in the history. The raw rows stay available for audit.
- **Unresolved source rows.** Rows without a link to a contact. Multiple review candidates for one row count as one unresolved row.
- **Activity.** A visit or a purchase from 11 December 2024 through 11 December 2026, inclusive, in UTC.
- **Reachability.** Email is the only campaign channel configured. A contact needs a usable, unshared address and effective opt-in. The presence of a phone number alone gives no SMS permission.

The first operational priority is to review the 32 unresolved rows. Ask customers for a verified identifier at the next interaction when the evidence is inconclusive. Keep the affected rows out of targeted audiences until their identity is resolved.
