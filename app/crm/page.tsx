import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { listContacts, readFilters, stages, emailStatuses, PAGE_SIZE, type Filters } from "../../lib/crm-data";
import styles from "./crm.module.css";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function pageUrl(filters: Filters, page: number) {
  const values = new URLSearchParams();
  if (filters.query) values.set("q", filters.query);
  if (filters.stage) values.set("stage", filters.stage);
  if (filters.consent) values.set("consent", filters.consent);
  if (page > 1) values.set("page", String(page));
  return values.size ? `/crm?${values.toString()}` : "/crm";
}

async function Directory({ searchParams }: PageProps) {
  await connection();
  const filters = readFilters(await searchParams);
  let directory;
  try {
    directory = await listContacts(filters);
  } catch (error) {
    console.error("Could not load CRM directory", error instanceof Error ? error.message : "unknown error");
    return <p className={styles.notice}>The directory is temporarily unavailable. Check the CRM server connection.</p>;
  }

  const page = directory.page;
  const pages = Math.ceil(directory.count / PAGE_SIZE);
  const first = (page - 1) * PAGE_SIZE + 1;
  const last = first + directory.contacts.length - 1;

  return (
    <>
      <dl className={styles.metrics}>
        <div><dt>Contacts</dt><dd>{directory.total.toLocaleString("en-IE")}</dd></div>
        <div><dt>Email opt-in</dt><dd>{directory.optedIn.toLocaleString("en-IE")}</dd></div>
        <div><dt>Need identity review</dt><dd>{directory.review.toLocaleString("en-IE")}</dd></div>
      </dl>

      <section className={styles.panel} aria-labelledby="directory-title">
        <div className={styles.panelHeader}>
          <h2 id="directory-title">Customer directory</h2>
          {directory.demoId !== undefined && (
            <Link className={styles.textLink} href={`/crm/contacts/${directory.demoId}`}>See a three-channel example <span aria-hidden="true">↗</span></Link>
          )}
        </div>
        <form action="/crm" method="get" className={styles.filters}>
          <label className={styles.searchLabel}>
            <span>Search contacts</span>
            <input name="q" type="search" defaultValue={filters.query} maxLength={100} placeholder="Name, city or email" />
          </label>
          <label>
            <span>Lifecycle</span>
            <select name="stage" defaultValue={filters.stage}>
              <option value="">All stages</option>
              {Object.entries(stages).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>
            <span>Email consent</span>
            <select name="consent" defaultValue={filters.consent}>
              <option value="">All statuses</option>
              {Object.entries(emailStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <button type="submit" className={styles.button}>Search</button>
        </form>

        {directory.contacts.length ? (
          <>
            <div className={styles.scroll}>
              <table className={styles.table}>
                <caption className={styles.srOnly}>Contacts matching the selected filters</caption>
                <thead><tr><th scope="col">Name</th><th scope="col">City</th><th scope="col">Lifecycle</th><th scope="col">Email consent</th><th scope="col">Last activity</th></tr></thead>
                <tbody>
                  {directory.contacts.map(contact => (
                    <tr key={contact.contact_id}>
                      <th scope="row">
                        <Link className={styles.contactLink} href={`/crm/contacts/${contact.contact_id}`}>
                          {contact.full_name || "Unnamed contact"}
                        </Link>
                      </th>
                      <td>{contact.city ?? "—"}</td>
                      <td>{stages[contact.lifecycle_stage]}</td>
                      <td><span className={styles.status} data-status={contact.email_status}>{emailStatuses[contact.email_status]}</span></td>
                      <td className={styles.number}>
                        {contact.last_activity ? new Date(contact.last_activity).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className={styles.pagination} aria-label="Contacts pages">
              <p>{first}–{last} of {directory.count}</p>
              <div>
                {page > 1 && <Link href={pageUrl(filters, page - 1)}>Previous</Link>}
                <span>Page {page} of {pages}</span>
                {page < pages && <Link href={pageUrl(filters, page + 1)}>Next</Link>}
              </div>
            </nav>
          </>
        ) : (
          <p className={styles.notice}>No contacts match your search. <Link className={styles.textLink} href="/crm">Clear filters</Link></p>
        )}
      </section>
    </>
  );
}

export default function CrmHome(props: PageProps) {
  return (
    <>
      <header className={styles.pageHeader}>
        <h1>Contacts</h1>
        <p>Find customer profiles, consent and activity across web, store and events.</p>
      </header>
      <Suspense fallback={<p className={styles.notice} role="status">Loading contacts…</p>}>
        <Directory {...props} />
      </Suspense>
    </>
  );
}
