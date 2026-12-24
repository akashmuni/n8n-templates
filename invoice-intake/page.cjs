// The approval page and email text. Everything on an invoice comes from a stranger, so it is always escaped.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const list = (v) => { try { const a = JSON.parse(v || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } };
const shell = (title, inner) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>body{font:16px/1.5 Arial,sans-serif;max-width:720px;margin:6vh auto;padding:0 20px;color:#1b1d20}h1{font-size:24px}table{border-collapse:collapse;width:100%;margin:16px 0}td,th{text-align:left;padding:8px 6px;border-bottom:1px solid #ddd;vertical-align:top}.bad{background:#fdeceb;border-left:4px solid #b3261e;padding:12px 16px}.note{background:#fff6de;border-left:4px solid #9a6700;padding:12px 16px}button{font:inherit;padding:12px 20px;margin:16px 8px 0 0;border:1px solid #1b1d20;border-radius:6px;background:#fff;cursor:pointer}button.main{background:#1b1d20;color:#fff}ul{margin:6px 0;padding-left:20px}</style></head><body>${inner}</body></html>`;
const items = (a) => `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;

function reviewPage(row) {
  if (!row || !row.token) return shell("Not found", "<h1>Not found</h1><p>This invoice is not in the list.</p>");
  if (row.status !== "waiting") return shell("Already decided", `<h1>Already ${esc(row.status)}</h1><p>${esc(row.supplier)} ${esc(row.invoice_number)}</p>`);
  const stop = list(row.stop), look = list(row.look), lines = list(row.lines);
  const facts = [["Supplier", row.supplier], ["Invoice number", row.invoice_number], ["Date", row.invoice_date], ["Due", row.due_date], ["Tax", row.tax], ["Total", `${row.total ?? ""} ${row.currency ?? ""}`], ["Bank account", row.bank_account], ["File", row.file_name]];
  return shell("Check this invoice", `<h1>Check this invoice</h1>
${stop.length ? `<div class="bad"><b>Do not approve before you have looked at this:</b>${items(stop)}</div>` : ""}${look.length ? `<div class="note"><b>Worth a look:</b>${items(look)}</div>` : ""}${!stop.length && !look.length ? "<p>The sums add up, and every number is printed on the invoice.</p>" : ""}
<table>${facts.filter(([, v]) => String(v ?? "").trim()).map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join("")}</table>
${lines.length ? `<table><tr><th>Line</th><th>Quantity</th><th>Price</th><th>Amount</th></tr>${lines.map((l) => `<tr><td>${esc(l.description)}</td><td>${esc(l.quantity)}</td><td>${esc(l.unit_price)}</td><td>${esc(l.amount)}</td></tr>`).join("")}</table>` : ""}
<p>Compare this with the PDF attached to the email.</p>
<form method="post">${stop.length ? '<label><input type="checkbox" name="checked" value="yes" required> I have checked the problems above</label><br>' : ""}<button class="main" name="decision" value="approved">Approve</button><button name="decision" value="rejected" formnovalidate>Reject</button></form>`);
}

// What a pressed button may do. Problems need the tick box, and an invoice can only be decided once.
function decide(row, body) {
  const b = body || {}, decision = b.decision === "approved" || b.decision === "rejected" ? b.decision : null;
  if (!row || !row.token || row.status !== "waiting" || !decision) return { ok: false, page: reviewPage(row) };
  if (decision === "approved" && list(row.stop).length && b.checked !== "yes") return { ok: false, page: reviewPage(row) };
  return { ok: true, decision };
}

const donePage = (kind) => ({
  approved: shell("Approved", "<h1>Approved</h1><p>The invoice is saved. If the sheet step is on, it is in your sheet too.</p>"),
  rejected: shell("Rejected", "<h1>Rejected</h1><p>Nothing was added to your sheet.</p>"),
  sheet: shell("Approved, not in the sheet", "<h1>Approved, but not in your sheet</h1><p>The invoice is saved in n8n, but the sheet could not be reached. Please add this one by hand.</p>"),
})[kind];

function approvalEmail(row, url) {
  const one = (s) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const stop = list(row.stop), look = list(row.look), head = stop.length ? "Problem found" : look.length ? "Please look" : "Ready to approve";
  const name = one(row.supplier) || one(row.file_name) || "an invoice";
  return {
    subject: `${head}: ${name} ${one(row.total)} ${one(row.currency)}`.trim(),
    text: [`Invoice ${one(row.invoice_number) || "(no number)"} from ${name}`, `Total: ${one(row.total) || "not found"} ${one(row.currency)}`, "", ...(stop.length ? ["Problems:", ...stop.map((x) => "- " + x), ""] : []), ...(look.length ? ["Worth a look:", ...look.map((x) => "- " + x), ""] : []), "The original is attached. Check it and decide here:", `${url}?token=${row.token}`].join("\n"),
  };
}
module.exports = { reviewPage, decide, donePage, approvalEmail };
