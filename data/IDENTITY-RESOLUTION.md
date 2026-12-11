# Identity resolution

AC² Skin links online purchases, store tickets and event registrations to a CRM contact. Each original record keeps its source, transaction ID and raw row ID. A link records the matching rule and confidence score. Original values stay in the source tables.

| Pass | Rule | Rows |
| --- | --- | ---: |
| 1 | Same normalised email with consistent names and phones. Block a shared email when those fields conflict. | 251 |
| 2 | Missing usable email and one clear contact for the exact normalised phone. Hold a phone shared across different names or email groups. | 116 |
| 3 | Different emails, same phone and a confirmed common name. Link and flag for review. | 12 |
| 4 | Weak name and city match, a shared identifier or conflicting evidence. Queue candidate contacts for review. | 32 |
| 5 | Create one contact for each remaining anchor record. | 259 |
| **Total** | **638 linked rows and 32 queued rows** | **670** |

An anchor is the source row that starts a contact record. Email groups have one provisional anchor each. A stronger already-recorded row link keeps its original rule if a later phone and name match combines two of those groups. Each pass 4 row can have multiple candidates. The 32 queued rows produced 37 candidate entries, plus 12 pass 3 flags.

## Compare with known identities

The matcher uses the three raw CSVs. The evaluation reads the synthetic identity labels after matching. Among linked records, zero CRM contacts combine records from different test people and zero test people split across multiple contacts. 259 of the 260 synthetic people have at least one linked row. A held shared-email case explains the missing linked contact. Zero false matches in this dataset does not establish accuracy on new data.

The demo contact P001 links online order ON-0001, event registration EV-0001 and shop ticket ST-0001. The event joins by email and the shop ticket joins by phone. Unresolved rows stay outside contact histories until review. Duplicate transaction IDs remain visible in the raw rows and are counted once when building the interaction history.

## Reproduce

From the repository root, run `node --test scripts/identity-resolution.test.mjs`, then `node scripts/build-identity-sql.mjs`. The latter command updates the JSON report and generates `supabase/seeds/02_resolve_identities.sql`.

Apply that SQL in the Supabase SQL Editor after importing the three source tables. It verifies the current source rows against the CSV input. The first run should show `251 | 116 | 12 | 32 | 259`. Repeating the same plan reuses stored contact IDs and keeps review status. An incompatible existing link or changed source row causes the transaction to roll back.
