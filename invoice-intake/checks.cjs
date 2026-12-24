// Checks an invoice after the AI has read it. The AI's answer is never trusted by itself:
// the sums must add up, and the numbers it gives must really be printed on the invoice.
// read: what the AI returned. text: the invoice's own text. earlier: invoices already saved.

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const cents = (v) => Math.round(v * 100);
const near = (a, b, allow = 0.02) => Math.abs(cents(a) - cents(b)) <= Math.round(allow * 100);
const plain = (s) => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]/gu, "");
// "INV-0012", "inv 12" and "INV/00012" are the same number.
const invoiceKey = (s) => (String(s ?? "").toLowerCase().match(/\p{L}+|\d+/gu) || []).map((p) => p.replace(/^0+(?=\d)/, "")).join("-");
const supplierKey = (s) => plain(String(s ?? "").toLowerCase().replace(/\b(ltd|limited|llc|inc|gmbh|pvt|private|plc|bv|srl|sarl|pty|co|company)\b\.?/g, " "));
const money = (v, cur) => `${v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur || ""}`.trim();

// Every amount printed in the text, in hundredths. "1.234,56", "1,234.56", "1 234,56" and "1,23,456.00" all work.
function printedAmounts(text) {
  const found = new Set();
  for (const [raw] of String(text ?? "").matchAll(/\d[\d.,'’\u00a0\u202f ]*\d|\d/g)) {
    // A space can separate thousands or just separate columns, so try both readings.
    const bits = raw.split(/[\u00a0\u202f ]+/), pieces = [...bits];
    for (let i = 0; i < bits.length; i++) for (let j = i + 1, t = bits[i]; j < bits.length && /^\d{3}(?!\d)/.test(bits[j]) && /^\d{1,3}(\d{3})*$/.test(t); j++) pieces.push((t += bits[j]));
    for (const piece of pieces) {
      const s = piece.replace(/[\s'’]/g, ""), last = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
      const whole = Number(s.replace(/[.,]/g, ""));
      const tail = last < 0 ? 0 : s.length - last - 1;
      if (tail !== 1 && tail !== 2) found.add(whole * 100);
      if (tail >= 1 && tail <= 2) found.add(Math.round(Number(s.slice(0, last).replace(/[.,]/g, "") + "." + s.slice(last + 1)) * 100));
    }
  }
  return found;
}

/** @param {{ read: any, text: any, earlier?: any[], today?: string }} input */
function checkInvoice({ read, text, earlier = [], today = new Date().toISOString().slice(0, 10) }) {
  const stop = [], look = [];
  const r = read || {}, lines = Array.isArray(r.lines) ? r.lines : [], cur = r.currency;
  if (String(text ?? "").trim().length < 40) return { result: "stop", stop: ["There is no readable text in this file. It is probably a scan or a photo, so please type it in by hand."], look };
  if (!read) return { result: "stop", stop: ["The AI could not read this invoice. Please type it in by hand."], look };
  if (r.is_invoice === false) stop.push("This does not look like an invoice.");
  for (const [key, label] of [["supplier", "supplier name"], ["invoice_number", "invoice number"], ["invoice_date", "invoice date"], ["currency", "currency"]]) if (!String(r[key] ?? "").trim()) stop.push(`The ${label} is missing.`);
  const total = num(r.total), subtotal = num(r.subtotal), tax = num(r.tax) ?? 0, discount = Math.abs(num(r.discount) ?? 0), shipping = num(r.shipping) ?? 0;
  if (total === null) stop.push("The total is missing.");

  // Do the sums again.
  let lineSum = 0, linesOk = lines.length > 0;
  lines.forEach((l, i) => {
    const q = num(l.quantity), u = num(l.unit_price), a = num(l.amount);
    if (a === null) { linesOk = false; stop.push(`Line ${i + 1} has no amount.`); return; }
    lineSum += a;
    // Unit prices are often printed rounded, so allow half a cent for each unit.
    if (q !== null && u !== null && !near(q * u, a, Math.max(0.02, Math.abs(q) * 0.005))) stop.push(`Line ${i + 1}: ${q} x ${u} is ${money(q * u, cur)}, but the invoice says ${money(a, cur)}.`);
    // Lines with neither are normal. One without the other means the reading missed something.
    if ((q === null) !== (u === null)) look.push(`Line ${i + 1}: the ${q === null ? "quantity" : "price"} could not be read, so this line was not calculated again.`);
  });
  if (!lines.length) stop.push("No lines were read, so the sums cannot be checked.");
  if (linesOk && total !== null) {
    const base = subtotal ?? lineSum - discount;
    // A subtotal may be printed before or after the discount.
    const before = near(lineSum, base), after = discount > 0 && near(lineSum - discount, base);
    if (!before && !after) stop.push(`The lines add up to ${money(lineSum, cur)}, but the subtotal says ${money(base, cur)}.`);
    const want = lineSum - discount + shipping + tax, taxInside = tax !== 0 && near(lineSum - discount + shipping, total);
    if (!near(want, total)) {
      if (taxInside) look.push("Tax looks included in the line prices. Please check the tax amount.");
      else stop.push(`The sum should be ${money(want, cur)}, but the total says ${money(total, cur)}.`);
    }
  }

  // Is what the AI returned really on the page?
  const printed = printedAmounts(text), onPage = (v) => v === null || v === 0 || printed.has(Math.abs(cents(v)));
  for (const [label, v] of [["total", total], ["subtotal", subtotal], ["tax", num(r.tax)], ["discount", num(r.discount)], ["shipping", num(r.shipping)]]) if (!onPage(v)) stop.push(`The ${label} ${money(v, cur)} is not printed on the invoice.`);
  lines.forEach((l, i) => { if (!onPage(num(l.amount))) stop.push(`The amount on line ${i + 1} is not printed on the invoice.`); });
  const flat = plain(text);
  if (r.invoice_number && !flat.includes(plain(r.invoice_number))) stop.push(`The invoice number ${r.invoice_number} is not printed on the invoice.`);
  if (r.supplier && !flat.includes(plain(r.supplier))) look.push("The supplier name is written differently on the invoice.");
  const iban = plain(r.bank_account);
  if (iban && !flat.includes(iban)) stop.push("The bank account is not printed on the invoice.");

  // Dates.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(r.invoice_date || "") && !Number.isNaN(Date.parse(r.invoice_date)) ? r.invoice_date : null;
  if (r.invoice_date && !date) stop.push("The invoice date could not be understood.");
  if (date) {
    const days = (Date.parse(today) - Date.parse(date)) / 864e5;
    if (days < -1) stop.push("The invoice date is in the future.");
    else if (days > 365) look.push("The invoice is more than a year old.");
    if (r.due_date && r.due_date < date) look.push("The due date is before the invoice date.");
  }
  if (total !== null && total <= 0) look.push("The total is zero or negative. This may be a credit note.");

  // Compare with what is already saved.
  const who = supplierKey(r.supplier), same = earlier.filter((e) => supplierKey(e.supplier) === who && e.status !== "rejected");
  if (r.supplier) {
    if (r.invoice_number && same.some((e) => invoiceKey(e.invoice_number) === invoiceKey(r.invoice_number))) stop.push(`Invoice ${r.invoice_number} from ${r.supplier} is already saved. This is probably a duplicate.`);
    else if (total !== null && same.some((e) => near(Number(e.total), total) && e.invoice_date === r.invoice_date)) look.push("Another invoice from this supplier has the same date and total.");
    if (!same.length) look.push("This is the first invoice from this supplier.");
    const known = same.filter((e) => e.status === "approved" && plain(e.bank_account)).map((e) => plain(e.bank_account));
    if (iban && known.length && !known.includes(iban)) stop.push("The bank account is different from last time. Call the supplier on a number you already have before paying.");
  }
  return { result: stop.length ? "stop" : look.length ? "look" : "ok", stop, look };
}

module.exports = { checkInvoice, printedAmounts, invoiceKey, supplierKey };
