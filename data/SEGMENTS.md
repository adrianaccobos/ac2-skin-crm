# Email segments

The academic demo uses fictional records and a reporting date of 11 December 2026. Segments save their criteria as JSON. Opening a saved segment runs the criteria again against the current records. The preview and CSV share the same eligibility query. The CSV contains a single email column because the proposed campaign only needs a delivery address.

| Segment | Entry rules | Eligible at the demo date |
| --- | --- | ---: |
| Sample to first purchase | The latest matching event sample was 7–30 days ago and the contact has no recorded purchase. The user can filter by sampled product and city. | 1 |
| Skin Prep Veil replenishment | The most recent purchase of AC006 was 45–75 days ago. The starting assumption is a 60-day replacement cycle. The user can change the product, day range and city. | 3 |

Both audiences require effective email opt-in, a usable address and a resolved, active contact. Shared addresses across active contacts are excluded. The demo only generates the audience and CSV.

## Proposed journey for sample follow-up

Seven days after a recorded event sample, check the contact against the sample segment. Enrol each eligible contact once and retain the sampled SKU. Exclude anyone with a prior purchase, an unresolved identity, an unavailable or shared email address, or without current opt-in. Assign eligible contacts randomly to a stable 80% treatment group and 20% holdout. The treatment group would receive one email with tips for the sampled product and a link to buy it. The holdout receives no campaign email. Suppress the email if the contact buys or loses eligibility before delivery. Close the measurement window 30 days after the sample.

Compare the proportion of enrolled contacts in each group who purchase the sampled SKU within 30 days of receiving the sample. Report the purchaser count, the enrolled count and the difference in conversion rates in percentage points. The demo audience is too small to estimate lift. This test is a plan for a larger future cohort.
