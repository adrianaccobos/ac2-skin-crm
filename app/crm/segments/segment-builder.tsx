"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { segmentLabels, type SegmentCriteria, type SegmentKind } from "../../../lib/crm-segment-rules";
import type { CatalogueProduct } from "../../../lib/crm-segments.server";
import styles from "../crm.module.css";
import segmentStyles from "./segments.module.css";

type Preview = {
  count: number;
  version: string;
  preview: { contact_id: number; full_name: string | null; latest_activity: string; sku: string }[];
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function SegmentBuilder({ initialCriteria, initialName, savedName, products }: {
  initialCriteria: SegmentCriteria; initialName: string; savedName?: string; products: CatalogueProduct[];
}) {
  const router = useRouter();
  const [kind, setKind] = useState(initialCriteria.kind);
  const [sku, setSku] = useState(initialCriteria.sku);
  const [minDays, setMinDays] = useState(String(initialCriteria.min_days));
  const [maxDays, setMaxDays] = useState(String(initialCriteria.max_days));
  const [city, setCity] = useState(initialCriteria.city);
  const [name, setName] = useState(initialName);
  const [lastQuery, setLastQuery] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [notice, setNotice] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);

  const invalidWindow = !/^\d{1,3}$/.test(minDays) || !/^\d{1,3}$/.test(maxDays)
    || Number(minDays) > Number(maxDays) || Number(maxDays) > 730;
  const valid = !invalidWindow && (kind === "sample_conversion" || Boolean(sku));
  const query = new URLSearchParams({ kind, sku, min_days: minDays, max_days: maxDays, city }).toString();
  const current = valid && lastQuery === query ? preview : null;
  const productName = (code: string) => products.find(product => product.sku === code)?.name ?? code;

  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/crm/segments/audience?${query}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message);
        if (!controller.signal.aborted) {
          setPreview(data);
          setNotice("");
          setLastQuery(query);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setPreview(null);
          setNotice(error instanceof Error ? error.message : "Could not load the audience.");
          setLastQuery(query);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, revision, valid]);

  function changeKind(next: SegmentKind) {
    setKind(next);
    if (next === "sample_conversion") {
      setSku("");
      setMinDays("7");
      setMaxDays("30");
    } else {
      setSku(products.find(product => product.sku === "AC006")?.sku ?? products[0]?.sku ?? "");
      setMinDays("45");
      setMaxDays("75");
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current || busy) return;
    setBusy(true);
    setActionNotice("");
    try {
      const response = await fetch("/crm/segments/audience", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, criteria: { kind, sku, city, min_days: Number(minDays), max_days: Number(maxDays) } }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message);
      router.push(`/crm/segments?saved=${data.id}`);
      router.refresh();
      setActionNotice("Segment saved.");
    } catch (error) {
      setActionNotice(error instanceof Error ? error.message : "Could not save the segment.");
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    if (!current || !current.count || busy) return;
    setBusy(true);
    setActionNotice("");
    try {
      const parameters = new URLSearchParams(query);
      parameters.set("download", "1");
      parameters.set("version", current.version);
      const response = await fetch(`/crm/segments/audience?${parameters.toString()}`);
      if (response.status === 409) {
        setLastQuery("");
        setRevision(value => value + 1);
      }
      if (!response.ok) throw new Error((await response.json()).message);
      const href = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = "ac2-skin-email-audience.csv";
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
      setActionNotice(`CSV downloaded with ${current.count} ${current.count === 1 ? "email" : "emails"}.`);
    } catch (error) {
      setActionNotice(error instanceof Error ? error.message : "Could not download the audience.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={segmentStyles.builder}>
      <section className={styles.panel} aria-labelledby="criteria-title">
        <div className={styles.panelHeader}><h2 id="criteria-title">{savedName ?? "Audience criteria"}</h2></div>
        <div className={`${styles.filters} ${segmentStyles.criteria}`}>
          <label><span>Audience type</span>
            <select value={kind} onChange={event => changeKind(event.target.value as SegmentKind)}>
              {Object.entries(segmentLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
            </select>
          </label>
          <label><span>Product</span>
            <select value={sku} onChange={event => setSku(event.target.value)}>
              {kind === "sample_conversion" && <option value="">All sampled products</option>}
              {products.map(product => <option key={product.sku} value={product.sku}>{product.name}</option>)}
            </select>
          </label>
          <label><span>Minimum days since activity</span>
            <input type="number" min="0" max="730" value={minDays} onChange={event => setMinDays(event.target.value)} />
          </label>
          <label><span>Maximum days since activity</span>
            <input type="number" min="0" max="730" value={maxDays} onChange={event => setMaxDays(event.target.value)} />
          </label>
          <label><span>City (optional)</span>
            <input type="text" maxLength={70} value={city} placeholder="All cities" onChange={event => setCity(event.target.value)} />
          </label>
        </div>
        <p className={segmentStyles.rule}>
          {kind === "sample_conversion"
            ? "Uses the latest matching sample. Contacts with a recorded purchase are excluded."
            : "Uses the last purchase of the selected product."}
        </p>
        <p className={segmentStyles.rule}>Email opt-in is required. Contacts with unresolved identity are excluded.</p>
      </section>

      <section className={styles.panel} aria-labelledby="preview-title">
        <div className={styles.panelHeader}>
          <div>
            <h2 id="preview-title">Audience preview</h2>
            <p className={segmentStyles.count} aria-live="polite">
              {current ? `${current.count} eligible ${current.count === 1 ? "contact" : "contacts"}`
                : !valid ? "Check the day range and product." : (lastQuery === query && notice) || "Updating audience…"}
            </p>
          </div>
          <button type="button" className={styles.button} disabled={!current?.count || busy} onClick={download}>Download CSV</button>
        </div>
        {current && current.count > 0 && (
          <div className={styles.scroll}>
            <table className={styles.table}>
              <caption className={styles.srOnly}>First six eligible contacts</caption>
              <thead><tr><th scope="col">Contact</th><th scope="col">Relevant activity</th><th scope="col">Product</th></tr></thead>
              <tbody>{current.preview.map(person => (
                <tr key={person.contact_id}>
                  <th scope="row">{person.full_name ?? "Unnamed contact"}</th>
                  <td>{dateFormat.format(new Date(person.latest_activity))}</td>
                  <td>{productName(person.sku)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      <section className={styles.panel} aria-labelledby="save-title">
        <div className={styles.panelHeader}><h2 id="save-title">Save definition</h2></div>
        <form className={styles.filters} onSubmit={save}>
          <label className={styles.searchLabel}>
            <span>Segment name</span>
            <input minLength={2} maxLength={60} required value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Madrid sample follow-up" />
          </label>
          <button className={styles.button} type="submit" disabled={!current || busy || name.trim().length < 2}>
            {savedName ? "Save as new segment" : "Save segment"}
          </button>
        </form>
        {actionNotice && <p className={segmentStyles.rule} role="status">{actionNotice}</p>}
      </section>
    </div>
  );
}
