# AC² Skin CRM

**Adriana Casillas Cobos · Data Driven Marketing · Individual project**

[Open the live CRM](https://ac2-skin-crm.vercel.app/crm) · [Three-channel example](https://ac2-skin-crm.vercel.app/crm/contacts/51) · [Segments](https://ac2-skin-crm.vercel.app/crm/segments) · [Data quality](https://ac2-skin-crm.vercel.app/crm/quality) · [Product catalogue](https://ac2-skin-crm.vercel.app/catalogue)

AC² Skin is a fictional Madrid skincare brand that sells online and in a boutique and hands out samples at pop-up events. Its teams see different parts of the same customer journey. The CRM links those records so marketing can see whether a person bought the product they tried, recognise repeat buyers and build follow-up audiences with effective email consent.

```mermaid
flowchart LR
  S["Online orders · store tickets · event registrations"] --> L["Source links"]
  L --> C["Contact · permanent CRM ID"]
  C --> H["Purchases, visits and samples"]
  C --> E["Email consent history"]
  H --> A["Saved segment rules"]
  E --> A
```

## How records match

1. **251 rows** matched on an exact, unambiguous normalised email.
2. **116 rows** with no usable email matched one contact by exact phone.
3. **12 rows** with different emails matched by exact phone and consistent name, then were flagged for review.
4. **32 rows** with weak or conflicting evidence went to manual review.
5. **259 records** started new contacts with permanent CRM IDs.

## Data quality at 11 December 2026

| Measure | Count | Share |
| --- | ---: | ---: |
| Contacts with a usable email | 209 / 259 | 80.7% |
| Contacts with effective email consent | 131 / 259 | 50.6% |
| Duplicate source rows found and merged in the history | 15 / 670 | 2.2% |
| Unresolved source rows | 32 / 670 | 4.8% |
| Contacts with no activity in 24 months | 21 / 259 | 8.1% |
| Contacts unreachable through the configured campaign channel | 128 / 259 | 49.4% |

## Activation and next step

The CRM builds two email audiences, first purchase after a sample and Skin Prep Veil replenishment. Rules are recalculated when opened. The CSV contains only the eligible email addresses. Next, I would review the 32 unresolved rows and run a controlled test of the sample follow-up with a larger cohort.

[Identity rules](data/IDENTITY-RESOLUTION.md) · [Audience and experiment rules](data/SEGMENTS.md) · [Quality definitions](data/DATA-QUALITY.md)

All contact and transaction data are fictional. The CRM uses Next.js, Supabase PostgreSQL and Vercel. I used ChatGPT to help design, implement and test the project, then validated the results in Supabase and on the deployed site.
