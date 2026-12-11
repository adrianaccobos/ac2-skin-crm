import "server-only";
import { createClient } from "@supabase/supabase-js";

export const PAGE_SIZE = 15;

export const stages = {
  prospect: "Prospect",
  customer: "Customer",
  repeat: "Repeat customer",
  lapsed: "Lapsed",
} as const;

export const emailStatuses = {
  opted_in: "Opted in",
  opted_out: "Opted out",
  needs_review: "Needs review",
  no_email: "No email",
  unknown: "Unknown",
} as const;

type Stage = keyof typeof stages;
type EmailStatus = keyof typeof emailStatuses;

export type Filters = { query: string; stage: Stage | ""; consent: EmailStatus | ""; page: number };

export type ContactSummary = {
  contact_id: number;
  full_name: string | null;
  city: string | null;
  phone: string | null;
  lifecycle_stage: Stage;
  email: string | null;
  email_status: EmailStatus;
  interaction_count: number;
  purchase_count: number;
  total_spend_eur: number;
  last_activity: string | null;
};

const contactFields = "contact_id,full_name,city,phone,lifecycle_stage,email,email_status,interaction_count,purchase_count,total_spend_eur,last_activity";

const channels = { online: "Online", store: "Store", events: "Event" } as const;

export function channelLabel(source: keyof typeof channels) {
  return channels[source];
}

export const matchMethods = {
  new_contact: "Contact created",
  email_exact: "Exact email",
  phone_exact: "Exact phone",
  phone_name_flagged: "Phone and name · flagged",
  manual_review: "Manual review",
} as const;

export function readFilters(params: Record<string, string | string[] | undefined>): Filters {
  const clean = (key: string) => typeof params[key] === "string" ? params[key] : "";
  const stage = clean("stage");
  const consent = clean("consent");
  const rawPage = clean("page");
  const page = /^\d{1,5}$/.test(rawPage) ? Math.min(10_000, Math.max(1, Number(rawPage))) : 1;
  return {
    query: clean("q").trim().slice(0, 100),
    stage: Object.hasOwn(stages, stage) ? stage as Stage : "",
    consent: Object.hasOwn(emailStatuses, consent) ? consent as EmailStatus : "",
    page,
  };
}

export function getCrmServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key?.startsWith("sb_secret_")) {
    throw new Error("Missing Supabase connection settings for the CRM server");
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function requireCrmSuccess(result: { error: null | { code: string } }) {
  if (result.error) {
    // Capture the error class without logging any query parameters or contact records.
    throw new Error(`CRM data request failed (${result.error.code})`);
  }
}

export async function listContacts(filters: Filters) {
  const db = getCrmServerClient();
  const search = filters.query.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^\p{L}\p{N}@.+\- ]/gu, " ").replace(/\s+/gu, " ").trim();

  const filteredQuery = (head: boolean) => {
    let query = db.from("crm_contact_directory").select(contactFields, { count: "exact", head });
    if (filters.query) query = search ? query.ilike("search_text", `%${search}%`) : query.eq("contact_id", 0);
    if (filters.stage) query = query.eq("lifecycle_stage", filters.stage);
    if (filters.consent) query = query.eq("email_status", filters.consent);
    return query;
  };

  const [resultsCount, total, optedIn, review, demo] = await Promise.all([
    filteredQuery(true),
    db.from("crm_contact_directory").select("contact_id", { count: "exact", head: true }),
    db.from("crm_contact_directory").select("contact_id", { count: "exact", head: true }).eq("email_status", "opted_in"),
    db.from("crm_contact_directory").select("contact_id", { count: "exact", head: true }).eq("email_status", "needs_review"),
    db.from("contact_source_link").select("contact_id").eq("source", "online").eq("raw_id", "ON-ROW-0001").maybeSingle(),
  ]);
  for (const result of [resultsCount, total, optedIn, review, demo]) requireCrmSuccess(result);

  const count = resultsCount.count ?? 0;
  const page = Math.min(filters.page, Math.max(1, Math.ceil(count / PAGE_SIZE)));
  const start = (page - 1) * PAGE_SIZE;
  let contacts: ContactSummary[] = [];
  if (count) {
    const results = await filteredQuery(false).order("full_name", { nullsFirst: false }).order("contact_id")
      .range(start, start + PAGE_SIZE - 1);
    requireCrmSuccess(results);
    contacts = (results.data ?? []) as ContactSummary[];
  }
  return {
    contacts, count, page,
    total: total.count ?? 0,
    optedIn: optedIn.count ?? 0,
    review: review.count ?? 0,
    demoId: demo.data?.contact_id as number | undefined,
  };
}

export async function loadContact(id: number) {
  const db = getCrmServerClient();
  const found = await db.from("crm_contact_directory").select(contactFields).eq("contact_id", id).maybeSingle();
  requireCrmSuccess(found);
  if (!found.data) return null;

  const [activity, sources, consent] = await Promise.all([
    db.from("interaction")
      .select("interaction_id,source,source_ref,raw_id,type,occurred_at,amount_eur,interaction_item(sku,item_type,quantity,product(name))")
      .eq("contact_id", id).order("occurred_at", { ascending: false }).order("interaction_id"),
    db.from("contact_source_link").select("source,source_ref,raw_id,match_method,match_score")
      .eq("contact_id", id).order("source").order("raw_id"),
    db.from("consent_event").select("consent_id,address,opted_in,recorded_at,source,source_ref")
      .eq("contact_id", id).eq("channel", "email").order("recorded_at", { ascending: false }).order("consent_id"),
  ]);
  for (const result of [activity, sources, consent]) requireCrmSuccess(result);

  const eventIds = (activity.data ?? []).filter(row => row.source === "events").map(row => row.raw_id);
  const eventNames = new Map<string, string>();
  if (eventIds.length) {
    const eventRows = await db.from("source_events").select("raw_id,event_name").in("raw_id", eventIds);
    requireCrmSuccess(eventRows);
    for (const row of eventRows.data ?? []) eventNames.set(row.raw_id, row.event_name);
  }

  return {
    contact: found.data as ContactSummary,
    activity: activity.data ?? [],
    sources: sources.data ?? [],
    consent: consent.data ?? [],
    eventNames,
  };
}
