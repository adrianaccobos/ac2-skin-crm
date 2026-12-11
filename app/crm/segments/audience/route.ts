import { NextResponse } from "next/server";
import { asAudienceCsv, evaluateSegment, saveSegment } from "../../../../lib/crm-segments.server";
import { parseSegmentCriteria } from "../../../../lib/crm-segment-rules";

const noStore = { "Cache-Control": "no-store" };

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: noStore });
}

function dayParam(parameters: URLSearchParams, name: string) {
  const value = parameters.get(name);
  return value !== null && /^\d{1,3}$/.test(value) ? Number(value) : NaN;
}

export async function GET(request: Request) {
  const args = new URL(request.url).searchParams;
  const criteria = parseSegmentCriteria({
    kind: args.get("kind"), sku: args.get("sku") ?? "", city: args.get("city") ?? "",
    min_days: dayParam(args, "min_days"), max_days: dayParam(args, "max_days"),
  });
  if (!criteria) return json({ message: "Check the product and day range." }, 400);

  try {
    const { people, version } = await evaluateSegment(criteria);
    if (args.get("download") === "1") {
      if (args.get("version") !== version) {
        return json({ message: "The audience changed. Refresh the preview before exporting." }, 409);
      }
      return new Response(asAudienceCsv(people), {
        headers: {
          ...noStore,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="ac2-skin-email-audience.csv"',
          "X-Audience-Count": String(people.length),
        },
      });
    }
    const preview = people.slice(0, 6).map(({ contact_id, full_name, latest_activity, sku }) =>
      ({ contact_id, full_name, latest_activity, sku }));
    return json({ count: people.length, version, preview });
  } catch (error) {
    console.error("Could not load CRM segment", error instanceof Error ? error.message : "unknown error");
    return json({ message: "The audience could not be calculated. Try again." }, 503);
  }
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return json({ message: "Invalid request." }, 415);
  }
  const input = await request.json().catch(() => null);
  const criteria = parseSegmentCriteria(input?.criteria);
  const name = typeof input?.name === "string" ? input.name.trim().replace(/\s+/gu, " ") : "";
  if (!criteria || name.length < 2 || name.length > 60 || /[\p{Cc}]/u.test(name)) {
    return json({ message: "Enter a segment name and valid criteria." }, 400);
  }

  try {
    const segment = await saveSegment(name, criteria);
    if (!segment) return json({ message: "That segment name is already in use." }, 409);
    return json(segment, 201);
  } catch (error) {
    console.error("Could not save CRM segment", error instanceof Error ? error.message : "unknown error");
    return json({ message: "The segment could not be saved. Try again." }, 503);
  }
}
