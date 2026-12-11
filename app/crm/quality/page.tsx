import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getCrmServerClient, requireCrmSuccess } from "../../../lib/crm-data";
import styles from "../crm.module.css";
import quality from "./quality.module.css";

export const metadata: Metadata = { title: "Data quality" };

const definitions = {
  usable_email: {
    title: "Usable email",
    unit: "contacts",
    detail: "Contacts with a normalised email address.",
  },
  consented: {
    title: "Email consent",
    unit: "contacts",
    detail: "Contacts with an effective email opt-in.",
  },
  duplicates: {
    title: "Duplicate records merged",
    unit: "source rows",
    detail: "Repeated receipts or registrations counted once in customer history.",
  },
  unresolved: {
    title: "Unresolved source rows",
    unit: "source rows",
    detail: "Rows without a confirmed contact link.",
  },
  inactive_24_months: {
    title: "No activity in 24 months",
    unit: "contacts",
    detail: "Contacts without a linked visit or purchase in the reporting window.",
  },
  unreachable: {
    title: "No reachable channel",
    unit: "contacts",
    detail: "Contacts without a usable, unshared email address and effective opt-in.",
  },
} as const;

type Metric = {
  metric: keyof typeof definitions;
  numerator: number;
  denominator: number;
  duplicates_found: number | null;
};

const whole = new Intl.NumberFormat("en-GB");
const percentage = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 1 });

async function QualityMetrics() {
  await connection();
  let metrics: Metric[];
  try {
    const result = await getCrmServerClient().from("crm_data_quality")
      .select("metric,numerator,denominator,duplicates_found").order("position");
    requireCrmSuccess(result);
    metrics = (result.data ?? []) as Metric[];
    if (metrics.length !== Object.keys(definitions).length) throw new Error("Incomplete CRM metrics");
  } catch (error) {
    console.error("Could not load CRM data quality", error instanceof Error ? error.message : "unknown error");
    return <p className={styles.notice}>The quality figures are temporarily unavailable.</p>;
  }

  return (
    <>
      <div className={quality.grid}>
        {metrics.map(({ metric, numerator, denominator, duplicates_found }) => {
          const definition = definitions[metric];
          const share = denominator > 0 ? numerator / denominator : null;
          return (
            <section className={quality.card} key={metric} aria-labelledby={metric}>
              <h2 id={metric}>{definition.title}</h2>
              <p className={quality.figure}>
                <strong>{whole.format(numerator)}</strong>
                <span>of {whole.format(denominator)} {definition.unit}</span>
              </p>
              {share !== null && (
                <div className={quality.share}>
                  <meter min={0} max={1} value={share} aria-labelledby={metric} />
                  <span>{percentage.format(share)}</span>
                </div>
              )}
              <p>{definition.detail}</p>
              {duplicates_found !== null && (
                <p>{whole.format(duplicates_found)} found
                  {denominator > 0 && ` (${percentage.format(duplicates_found / denominator)} of source rows)`}.</p>
              )}
            </section>
          );
        })}
      </div>
      <p className={quality.note}>Email is the only campaign channel configured in this demo.</p>
      <details className={quality.rules}>
        <summary>How customer records are matched</summary>
        <ol>
          <li>Link records with the same normalised email when the evidence identifies one person.</li>
          <li>When a usable email is missing, link by exact phone if it identifies one contact.</li>
          <li>When emails differ, link only if the exact phone and consistent name support the match. Flag it for review.</li>
          <li>Hold weak or conflicting matches for manual review. A shared email, a shared phone or name and city alone can be ambiguous.</li>
          <li>Give each remaining contact a new permanent CRM ID.</li>
        </ol>
      </details>
    </>
  );
}

export default function DataQualityPage() {
  return (
    <>
      <header className={styles.pageHeader}>
        <h1>Data quality</h1>
        <p>Identity, activity and email reachability as of 11 Dec 2026.</p>
      </header>
      <Suspense fallback={<p className={styles.notice} role="status">Loading quality figures…</p>}>
        <QualityMetrics />
      </Suspense>
    </>
  );
}
