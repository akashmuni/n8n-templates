// Writes enquiry-reminders.json from score.js and due.js. Run: node build.mjs
import { readFileSync, writeFileSync } from "node:fs";
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8").trim();
const nodes = [], connections = {};
const node = (name, type, typeVersion, x, y, parameters = {}, extra = {}) => nodes.push({ id: name.toLowerCase().replace(/\W+/g, "-"), name, type: "n8n-nodes-base." + type, typeVersion, position: [x, y], parameters, ...extra });
const link = (from, to, out = 0) => { const m = ((connections[from] ??= { main: [] }).main); while (m.length <= out) m.push([]); m[out].push({ node: to, type: "main", index: 0 }); };
const chain = (...names) => names.slice(1).forEach((n, i) => link(names[i], n));
const note = (name, x, y, width, height, content, color) => node(name, "stickyNote", 1, x, y, { content, width, height, ...(color ? { color } : {}) });
const table = { __rl: true, mode: "name", value: "website_enquiries" };
const where = (keyName, keyValue) => ({ matchType: "allConditions", filters: { conditions: [{ keyName, condition: "eq", keyValue }] } });
const set = (value) => ({ columns: { mappingMode: "defineBelow", value, matchingColumns: [], schema: [] } });
const row = (name, x, y, operation, parameters, extra) => node(name, "dataTable", 1.1, x, y, { resource: "row", operation, dataTableId: table, ...parameters }, extra);
const iff = (name, x, y, leftValue) => node(name, "if", 2.3, x, y, { conditions: { options: { caseSensitive: true, leftValue: "", typeValidation: "strict", version: 3 }, combinator: "and", conditions: [{ id: "c1", leftValue, rightValue: "", operator: { type: "boolean", operation: "true", singleValue: true } }] }, options: {} });
const retry = { retryOnFail: true, maxTries: 3, waitBetweenTries: 3000 };
const mail = (name, x, y, subject, text, extra) => node(name, "emailSend", 2.1, x, y, { fromEmail: "={{ $('Settings').first().json.fromEmail }}", toEmail: "={{ $('Settings').first().json.notifyEmail }}", subject, emailFormat: "text", text, options: { appendAttribution: false, replyTo: "={{ $json.email }}" } }, { ...retry, ...extra });
const page = (name, x, y, title, inner) => node(name, "respondToWebhook", 1.5, x, y, { respondWith: "text", responseBody: `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head><body style="font-family:Arial,sans-serif;max-width:480px;margin:15vh auto;padding:0 24px"><h1 style="font-size:24px">${title}</h1>${inner}</body></html>`, options: { responseHeaders: { entries: [{ name: "Content-Type", value: "text/html; charset=utf-8" }] } } });
const details = `From: {{ $json.name }} ({{ $json.email }})
Budget: {{ $json.budget || 'not given' }}
Priority: {{ $json.priority }} ({{ $json.reasons }})

{{ $json.message }}

Answered it? Stop the reminders here:
{{ $('Settings').first().json.answeredUrl }}?token={{ $json.token }}

Reply to this email to answer {{ $json.name }} directly.`;

note("Overview", -760, -420, 480, 940, `## Never forget a website enquiry
### How it works
Your website sends each enquiry to this workflow. It filters obvious sales pitches, scores the rest by budget, urgency and detail, and saves them in an n8n data table. High priority enquiries reach your inbox at once.

If you haven't marked an enquiry as answered after 20 hours, you get a reminder. You get two at most, and none at weekends. Each email has a link that stops the reminders.

### Setup
1. Run **Set up once** by hand. It creates the data table.
2. Fill in **Settings**. Copy the production URL of **Open answered link** into \`answeredUrl\`.
3. Add an SMTP credential to both email nodes.
4. Add a Header Auth credential to **New website enquiry**, then publish.
5. From your website's server, POST JSON with \`name\`, \`email\`, \`message\` and an optional \`budget\` and \`id\`.

### Customization
Change the words and points in **Label and score**, and the hours in **Settings**.`);
note("Note setup", -240, -420, 480, 260, "## 1. Create the table\nRun this once before you publish.", 7);
note("Note intake", 700, -480, 1580, 420, "## 2. Score and save\nKeeps one copy of a repeated enquiry. Emails you at once only when the priority is high.", 7);
note("Note start", -240, -100, 900, 480, "## Start and settings\nNew enquiries arrive here. The timer looks for forgotten ones every 30 minutes.", 7);
note("Note remind", 700, -40, 1580, 420, "## 3. Remind\nFinds open enquiries that are due. A failed email is not counted as sent.", 7);
note("Note answered", -240, 440, 1580, 520, "## 4. Mark as answered\nOpening the link only shows a button, so mail scanners can't stop a reminder by accident.", 7);

node("Set up once", "manualTrigger", 1, -180, -320);
node("Create enquiry table", "dataTable", 1.1, 40, -320, { resource: "table", operation: "create", tableName: table.value, columns: { column: [["enquiry_id"], ["token"], ["name"], ["email"], ["budget", "number"], ["message"], ["priority"], ["reasons"], ["status"], ["remind_at", "date"], ["reminders", "number"]].map(([name, type = "string"]) => ({ name, type })) }, options: { createIfNotExists: true } });
chain("Set up once", "Create enquiry table");

node("New website enquiry", "webhook", 2.1, -180, 20, { httpMethod: "POST", path: "website-enquiry", authentication: "headerAuth", options: {} }, { webhookId: "website-enquiry" });
node("Every 30 minutes", "scheduleTrigger", 1.2, -180, 210, { rule: { interval: [{ field: "minutes", minutesInterval: 30 }] } });
node("Settings", "set", 3.4, 100, 110, { assignments: { assignments: [
  ["notifyEmail", "YOUR_EMAIL"], ["fromEmail", "YOUR_WEBSITE_SENDER_EMAIL"], ["answeredUrl", "https://your-n8n.example.com/webhook/enquiry-answered"],
  ["timezone", "Europe/London"], ["hoursBeforeReminder", 20, "number"], ["maxReminders", 2, "number"],
].map(([name, value, type = "string"]) => ({ id: name, name, value, type })) }, options: {} }, { executeOnce: true });
iff("Is it a new enquiry?", 360, 110, "={{ $('New website enquiry').isExecuted }}");
link("New website enquiry", "Settings"); link("Every 30 minutes", "Settings"); link("Settings", "Is it a new enquiry?");

node("Label and score", "code", 2, 760, -300, { jsCode: read("score.js") });
node("Create private link token", "crypto", 1, 960, -300, { action: "generate", dataPropertyName: "token", encodingType: "uuid" });
row("Save enquiry", 1160, -300, "insert", set(Object.fromEntries(["enquiry_id", "token", "name", "email", "budget", "message", "priority", "reasons", "status", "remind_at", "reminders"].map((k) => [k, `={{ $json.${k} }}`]))));
row("Find first copy", 1360, -300, "get", { ...where("enquiry_id", "={{ $json.enquiry_id }}"), returnAll: false, limit: 1, orderBy: true, orderByColumn: "id", orderByDirection: "ASC" });
iff("Is this the first copy?", 1560, -300, "={{ $json.token === $('Save enquiry').first().json.token }}");
row("Remove repeat", 1780, -200, "deleteRows", where("token", "={{ $('Save enquiry').first().json.token }}"));
iff("High priority?", 1780, -360, "={{ $json.priority === 'high' }}");
mail("Email high priority alert", 2020, -360, "=High priority enquiry from {{ $json.name }}", "=" + details);
link("Is it a new enquiry?", "Label and score", 0);
chain("Label and score", "Create private link token", "Save enquiry", "Find first copy", "Is this the first copy?");
link("Is this the first copy?", "High priority?", 0); link("Is this the first copy?", "Remove repeat", 1); link("High priority?", "Email high priority alert");

row("Get open enquiries", 760, 100, "get", { ...where("status", "open"), returnAll: true });
node("Keep the ones due", "code", 2, 980, 100, { jsCode: read("due.js") });
mail("Email reminder", 1200, 100, "=No answer yet for {{ $json.name }}", "=" + details, { onError: "continueErrorOutput" });
row("Record reminder", 1480, 40, "update", { ...where("token", "={{ $('Keep the ones due').item.json.token }}"), ...set({ reminders: "={{ $('Keep the ones due').item.json.next_reminders }}", remind_at: "={{ $('Keep the ones due').item.json.next_remind_at }}" }) });
node("Report failed email", "stopAndError", 1, 1480, 220, { errorMessage: "A reminder email could not be sent. It will be tried again in 30 minutes." });
link("Is it a new enquiry?", "Get open enquiries", 1);
chain("Get open enquiries", "Keep the ones due", "Email reminder", "Record reminder"); link("Email reminder", "Report failed email", 1);

node("Open answered link", "webhook", 2.1, -180, 560, { httpMethod: "GET", path: "enquiry-answered", responseMode: "responseNode", options: {} }, { webhookId: "enquiry-answered-open" });
page("Ask for confirmation", 100, 560, "Did you answer this enquiry?", '<p>Reminders stop once you confirm.</p><form method="post"><button style="font:inherit;padding:12px 18px">Yes, answered</button></form>');
chain("Open answered link", "Ask for confirmation");
node("Confirm answered", "webhook", 2.1, -180, 740, { httpMethod: "POST", path: "enquiry-answered", responseMode: "responseNode", options: {} }, { webhookId: "enquiry-answered-confirm" });
row("Mark as answered", 100, 740, "update", { ...where("token", "={{ $json.query.token || 'missing' }}"), ...set({ status: "answered" }) }, { alwaysOutputData: true });
iff("Was it found?", 360, 740, "={{ $json.status === 'answered' }}");
page("Show done", 640, 660, "Done", "<p>No more reminders for this enquiry.</p>");
page("Show not found", 640, 800, "Nothing to change", "<p>This enquiry is not in the list.</p>");
chain("Confirm answered", "Mark as answered", "Was it found?"); link("Was it found?", "Show done", 0); link("Was it found?", "Show not found", 1);

writeFileSync(new URL("enquiry-reminders.json", import.meta.url), JSON.stringify({ name: "Never forget a website enquiry: score, alert and remind by email", nodes, connections, settings: { executionOrder: "v1" } }, null, 2) + "\n");
console.log(nodes.length + " nodes written");
