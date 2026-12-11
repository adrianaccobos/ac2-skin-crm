# Normalisation

The CRM compares consistent values while keeping the original source files and source tables intact. The normalisation functions return null for missing or unrecognised values. This report describes source rows before linking identities or removing duplicate transactions.

| Rule | What the CRM does |
| --- | --- |
| Email | Trim whitespace and lowercase. Keep dots and plus tags. Check the format without attempting delivery. All addresses are fictional. |
| Phone | Remove formatting and use +34 for Spanish mobile formats or +44 for UK mobile formats. UK examples use reserved fictional numbers. If the phone field is blank and the name field contains a parseable phone, recover the number and record that it came from the name field. |
| Name and city | Collapse whitespace, lowercase and remove accent marks for comparison. Keep the original value for display where usable. |
| Date | Accept ISO dates, DD/MM/YYYY dates and ISO timestamps in UTC. Validate the calendar date. Use midnight UTC for dates without a time and mark their precision as day. |
| Amount and consent | Parse amounts as integer cents. Convert explicit yes/no consent to true/false. A blank choice remains unknown. |

## Results for the supplied CSVs

| Source | Rows | Email null | Phone null | Name null | Date null | Phone recovered | Duplicate rows |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Online | 400 | 25 | 3 | 3 | 0 | 3 | 7 |
| Store | 150 | n/a | 5 | 4 | 0 | 4 | 5 |
| Events | 120 | 18 | 16 | 1 | 0 | 1 | 3 |
| **Total** | **670** | **43** | **24** | **8** | **0** | **8** | **15** |

The 43 null emails cover the online and event sources, which contain 520 rows. The store does not collect email addresses. Counts are by source row, so one person may appear more than once. Normalisation alone cannot determine whether two source rows belong to the same person.

## Reproduce

From the repository root, using the project's non-browser Node.js runtime:

```bash
node --test scripts/normalisation.test.mjs
node scripts/check-normalisation.mjs
```

The check reads the three CSVs and prints counts. Add `--json` to print the same report as JSON. The versioned `normalisation-report.json` captures the results for the supplied data.
