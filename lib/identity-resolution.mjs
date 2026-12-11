import { normalizeIdentity } from "./normalisation.ts";

function indexBy(rows, keyOf) {
  const groups = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
}

function distinctValues(rows, field) {
  return new Set(rows.map(row => row[field]).filter(Boolean));
}

const nameAndCity = row => row.name && row.city ? JSON.stringify([row.name, row.city]) : null;
const score = { email_exact: 1, phone_exact: 0.95, phone_name_flagged: 0.75, new_contact: 0 };
const byKey = (left, right) => left.order - right.order;

export function resolveIdentities(input) {
  const rows = [...input].sort((a, b) => a.sourceRank - b.sourceRank || a.raw.raw_id.localeCompare(b.raw.raw_id))
    .map((item, index) => {
      const row = { ...item, ...normalizeIdentity(item.raw), order: index };
      return { ...row, key: `${row.source}:${row.raw.raw_id}`, parent: null, method: null };
    });
  if (new Set(rows.map(row => row.key)).size !== rows.length) throw new Error("Repeated raw row identifier.");

  const emails = indexBy(rows, row => row.email);
  const phones = indexBy(rows, row => row.phone);
  const disputedEmails = new Set();
  const flagForReview = [];
  const root = row => {
    let candidate = row;
    while (candidate.parent) candidate = candidate.parent;
    return candidate;
  };

  function link(row, target, method) {
    if (row.method || row.parent || root(target) === row) {
      throw new Error(`Invalid repeat link for ${row.key}.`);
    }
    row.parent = target;
    row.method = method;
  }

  // Pass 1. Shared email addresses can be real. Conflicting names or phones require review.
  for (const [email, group] of emails) {
    if (distinctValues(group, "name").size > 1 || distinctValues(group, "phone").size > 1) {
      disputedEmails.add(email);
      continue;
    }
    const [main, ...matches] = group;
    for (const row of matches) link(row, main, "email_exact");
  }

  const trustedEmail = row => row.email && !disputedEmails.has(row.email);
  const unambiguousPhone = group =>
    distinctValues(group, "name").size <= 1 && group.every(row => !disputedEmails.has(row.email));

  // Pass 2. A phone may resolve an email-free row only when it points to one identity.
  for (const group of phones.values()) {
    if (!unambiguousPhone(group) || distinctValues(group, "email").size > 1) continue;
    const anchors = [...new Set(group.map(root))].sort(byKey);
    const main = anchors.find(trustedEmail) ?? anchors[0];
    for (const row of anchors) {
      if (row !== main && !row.email) link(row, main, "phone_exact");
    }
  }

  // Pass 3. Connect two email groups only via the same phone and a confirmed common name.
  for (const group of phones.values()) {
    if (!unambiguousPhone(group)) continue;
    const anchors = [...new Set(group.filter(trustedEmail).map(root))].sort(byKey);
    if (anchors.length < 2) continue;
    const [main, ...aliases] = anchors;
    if (!main.name || !aliases.every(row => row.name === main.name)) continue;

    for (const row of aliases) {
      link(row, main, "phone_name_flagged");
      flagForReview.push({ row, candidate: main, pass: 3, reason: "Same phone and name, different emails." });
    }
  }

  const membersByRoot = indexBy(rows, row => root(row).key);
  const established = new Set(rows.filter(row => {
    return root(row) === row && (membersByRoot.get(row.key).length > 1 || trustedEmail(row));
  }).map(row => row.key));
  const namesAndCities = indexBy(rows, nameAndCity);

  // Passes 4 and 5. Strongly identified roots are known first. Remaining rows
  // become a standalone contact only when they have no plausible candidate.
  const unresolved = new Set();
  for (const row of rows) {
    if (root(row) !== row || established.has(row.key)) continue;

    const considered = new Map();
    function consider(group, reason) {
      for (const peer of group ?? []) {
        const candidate = root(peer);
        if (candidate !== row && established.has(candidate.key) && !considered.has(candidate.key)) {
          considered.set(candidate.key, { candidate, reason });
        }
      }
    }

    consider(emails.get(row.email), "Email is shared or conflicts with other identity fields.");
    consider(phones.get(row.phone), "Phone is shared or conflicts with other identity fields.");
    consider(namesAndCities.get(nameAndCity(row)), "Name and city are the only matching evidence.");
    if (!considered.size) {
      established.add(row.key);
      continue;
    }

    unresolved.add(row.key);
    for (const { candidate, reason } of considered.values()) {
      flagForReview.push({ row, candidate, pass: 4, reason });
    }
  }

  const contacts = rows.filter(row => established.has(row.key)).map(anchor => {
    const members = membersByRoot.get(anchor.key);
    const display = members.find(row => row.name);
    const location = members.find(row => row.city);
    const email = members.find(trustedEmail);
    const phone = members.find(row => row.phone && unambiguousPhone(phones.get(row.phone)));

    return {
      anchor: anchor.key,
      fullName: display?.raw.full_name.trim().replace(/\s+/gu, " ") ?? null,
      name: display?.name ?? null,
      city: location?.raw.city.trim().replace(/\s+/gu, " ") ?? null,
      cityNormalized: location?.city ?? null,
      email: email?.email ?? null,
      phone: phone?.phone ?? null,
    };
  });

  const links = rows.filter(row => !unresolved.has(row.key)).map(row => {
    if (!established.has(root(row).key)) throw new Error(`Missing contact for ${row.key}.`);
    const method = row.method ?? "new_contact";
    return {
      anchor: root(row).key, source: row.source, rawId: row.raw.raw_id, reference: row.reference,
      method, score: score[method],
    };
  });

  const reviews = flagForReview.map(({ row, candidate, pass, reason }) => ({
    source: row.source, rawId: row.raw.raw_id, anchor: root(candidate).key, pass, reason,
  }));
  const counts = {
    totalRows: rows.length,
    pass1Email: links.filter(link => link.method === "email_exact").length,
    pass2Phone: links.filter(link => link.method === "phone_exact").length,
    pass3LinkedAndFlagged: links.filter(link => link.method === "phone_name_flagged").length,
    pass4RowsQueued: unresolved.size,
    pass5NewContacts: contacts.length,
    linkedRows: links.length,
    reviewCandidates: reviews.length,
  };
  return { contacts, links, reviews, counts };
}
