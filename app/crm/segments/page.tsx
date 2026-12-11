import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { listSegmentOptions } from "../../../lib/crm-segments.server";
import { defaultSegment } from "../../../lib/crm-segment-rules";
import styles from "../crm.module.css";
import segmentStyles from "./segments.module.css";
import { SegmentBuilder } from "./segment-builder";

export const metadata: Metadata = { title: "Segments" };
type Props = { searchParams: Promise<{ saved?: string | string[] }> };

async function SegmentsContent({ searchParams }: Props) {
  await connection();
  const { saved: requested } = await searchParams;

  let options;
  try {
    options = await listSegmentOptions();
  } catch (error) {
    console.error("Could not load segment setup", error instanceof Error ? error.message : "unknown error");
    return <p className={styles.notice}>The segment builder is temporarily unavailable.</p>;
  }

  const selected = options.saved.find(segment => String(segment.id) === requested);

  return (
    <div className={segmentStyles.workspace}>
      <section className={`${styles.panel} ${segmentStyles.saved}`} aria-labelledby="saved-segments">
        <div className={styles.panelHeader}><h2 id="saved-segments">Saved segments</h2></div>
        <div className={segmentStyles.savedList}>
          <Link className={segmentStyles.draft} href="/crm/segments" aria-current={!selected ? "page" : undefined}>+ New segment</Link>
          {options.saved.map(segment => (
            <Link href={`/crm/segments?saved=${segment.id}`} aria-current={segment.id === selected?.id ? "page" : undefined} key={segment.id}>
              {segment.name}
            </Link>
          ))}
        </div>
      </section>
      <SegmentBuilder key={selected?.id ?? "draft"} initialCriteria={selected?.criteria ?? defaultSegment}
        initialName={selected?.name ?? ""} savedName={selected?.name} products={options.products} />
    </div>
  );
}

export default function SegmentsPage(props: Props) {
  return (
    <>
      <header className={styles.pageHeader}>
        <h1>Segments</h1>
        <p>Build and save email audiences based on customer activity. Demo date · 11 Dec 2026.</p>
      </header>
      <Suspense fallback={<p className={styles.notice} role="status">Loading segments…</p>}>
        <SegmentsContent {...props} />
      </Suspense>
    </>
  );
}
