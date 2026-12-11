import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { channelLabel, emailStatuses, loadContact, matchMethods, stages } from "../../../../lib/crm-data";
import styles from "../../crm.module.css";

export const metadata: Metadata = { title: "Contact history" };

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const eur = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });
type Props = { params: Promise<{ id: string }> };
type Source = Parameters<typeof channelLabel>[0];

async function Profile({ params }: Props) {
  await connection();
  const { id } = await params;
  if (!/^[1-9]\d{0,14}$/.test(id)) notFound();

  let profile;
  try {
    profile = await loadContact(Number(id));
  } catch (error) {
    console.error("Could not load CRM contact", error instanceof Error ? error.message : "unknown error");
    return <p className={styles.notice}>Customer information is temporarily unavailable.</p>;
  }
  if (!profile) notFound();

  const { contact, activity, sources, consent, eventNames } = profile;
  return (
    <>
      <header className={styles.pageHeader}>
        <p className={styles.reference}>Contact {contact.contact_id}</p>
        <h1>{contact.full_name ?? "Unnamed contact"}</h1>
        <p>{[contact.city, stages[contact.lifecycle_stage]].filter(Boolean).join(" · ")}</p>
      </header>

      <div className={styles.profileGrid}>
        <section className={styles.panel} aria-labelledby="profile-title">
          <div className={styles.panelHeader}><h2 id="profile-title">Contact details</h2></div>
          <dl className={styles.details}>
            <div><dt>Email</dt><dd>{contact.email ?? "—"}</dd></div>
            <div><dt>Phone</dt><dd>{contact.phone ?? "—"}</dd></div>
            <div><dt>Email consent</dt><dd><span className={styles.status} data-status={contact.email_status}>{emailStatuses[contact.email_status]}</span></dd></div>
          </dl>
        </section>

        <section className={styles.panel} aria-labelledby="purchase-title">
          <div className={styles.panelHeader}><h2 id="purchase-title">Purchase summary</h2></div>
          <dl className={styles.details}>
            <div><dt>Purchases</dt><dd>{contact.purchase_count}</dd></div>
            <div><dt>Total spent</dt><dd>{eur.format(contact.total_spend_eur)}</dd></div>
            <div><dt>Last activity</dt><dd>{contact.last_activity ? date.format(new Date(contact.last_activity)) : "—"}</dd></div>
          </dl>
        </section>
      </div>

      <section className={styles.panel} aria-labelledby="timeline-title">
        <div className={styles.panelHeader}>
          <h2 id="timeline-title">Activity timeline</h2>
          <span className={styles.muted}>{contact.interaction_count} interactions</span>
        </div>
        {activity.length ? <ol className={styles.timeline}>
          {activity.map(entry => (
            <li key={entry.interaction_id}>
              <span className={styles.timelineDate}>{date.format(new Date(entry.occurred_at))}</span>
              <div className={styles.timelineDetail}>
                <h3>{entry.source === "events" ? eventNames.get(entry.raw_id) || "Event visit" : `${channelLabel(entry.source as Source)} purchase`}</h3>
                <p>{entry.source_ref}</p>
                <ul>
                  {(entry.interaction_item ?? []).map(item => {
                    const product = item.product as { name: string } | { name: string }[] | null;
                    const name = (Array.isArray(product) ? product[0]?.name : product?.name) ?? item.sku;
                    return <li key={item.sku}>{item.item_type === "sample" ? "Sample · " : `${item.quantity} × `}{name}</li>;
                  })}
                </ul>
              </div>
              <span className={styles.timelineAmount}>{entry.type === "purchase" ? eur.format(entry.amount_eur) : "Event"}</span>
            </li>
          ))}
        </ol> : <p className={styles.notice}>No interactions have been linked to this contact.</p>}
      </section>

      <section className={styles.panel} aria-labelledby="sources-title">
        <div className={styles.panelHeader}><h2 id="sources-title">Linked source records</h2></div>
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead><tr><th scope="col">Channel</th><th scope="col">Transaction</th><th scope="col">Original row</th><th scope="col">Match rule</th><th scope="col">Confidence</th></tr></thead>
            <tbody>{sources.map(entry => (
              <tr key={`${entry.source}:${entry.raw_id}`}>
                <td>{channelLabel(entry.source as Source)}</td><td>{entry.source_ref}</td><td>{entry.raw_id}</td>
                <td>{matchMethods[entry.match_method as keyof typeof matchMethods]}</td>
                <td>{entry.match_method === "new_contact" ? "—" : (Number(entry.match_score) * 100).toFixed(0) + "%"}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="consent-title">
        <div className={styles.panelHeader}><h2 id="consent-title">Email consent history</h2></div>
        {consent.length ? <div className={styles.scroll}>
          <table className={styles.table}>
            <thead><tr><th scope="col">Date</th><th scope="col">Address</th><th scope="col">Decision</th><th scope="col">Source</th></tr></thead>
            <tbody>{consent.map(entry => (
              <tr key={entry.consent_id}>
                <td>{date.format(new Date(entry.recorded_at))}</td><td>{entry.address}</td>
                <td>{entry.opted_in ? "Opted in" : "Opted out"}</td>
                <td>{channelLabel(entry.source as Source)} · {entry.source_ref}</td>
              </tr>
            ))}</tbody>
          </table>
        </div> : <p className={styles.notice}>No explicit email consent decisions are recorded.</p>}
      </section>
    </>
  );
}

export default function ContactPage(props: Props) {
  return (
    <>
      <Link className={styles.back} href="/crm">← All contacts</Link>
      <Suspense fallback={<p className={styles.notice} role="status">Loading contact…</p>}>
        <Profile {...props} />
      </Suspense>
    </>
  );
}
