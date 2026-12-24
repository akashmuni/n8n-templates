// Label, score and time each enquiry. Change the words and points to suit your business.
const settings = $('Settings').first().json;
const body = $('New website enquiry').first().json.body ?? {};
const text = (v, max) => String(v ?? '').trim().slice(0, max);

const enquiry = {
  name: text(body.name, 100).replace(/\s+/g, ' '),
  email: text(body.email, 254).replace(/\s+/g, ''),
  budget: Number(String(body.budget ?? '').replace(/[^0-9.]/g, '')) || 0,
  message: text(body.message, 5000),
};
if (!enquiry.name || !enquiry.email || !enquiry.message) {
  throw new Error('The enquiry needs a name, an email and a message');
}

const message = enquiry.message.toLowerCase();
const now = DateTime.now().setZone(settings.timezone);

// One weak sign is never enough to call something spam: real clients send links too.
const pitchSigns = [
  /\b(guest|sponsored) posts?\b/,
  /\b(buy|sell|offer|provide)\w* (high.quality |dofollow )*backlinks\b/,
  /\b(casino|betting|forex signals)\b/,
  /\b(first|1st|#1) page (of|on) google\b/,
  /\bemail list\b/,
].filter((sign) => sign.test(message)).length;
const links = (message.match(/https?:\/\//g) ?? []).length;
const spam = pitchSigns >= 2 || links >= 6;

let score = 0;
const reasons = [];
const add = (points, why) => { score += points; reasons.push(why); };
if (enquiry.budget >= 5000) add(3, 'budget of 5,000 or more');
else if (enquiry.budget >= 2000) add(2, 'budget of 2,000 or more');
if (/\b(asap|urgent|urgently|deadline|this week|next week|right away|immediately)\b/.test(message)) add(2, 'time pressure');
if (enquiry.message.length >= 200) add(1, 'detailed message');

// First reminder. If it lands on a weekend, move it to Monday 10:00.
let remindAt = now.plus({ hours: Number(settings.hoursBeforeReminder) });
if (remindAt.weekday > 5) {
  remindAt = remindAt.plus({ days: 8 - remindAt.weekday }).set({ hour: 10, minute: 0, second: 0, millisecond: 0 });
}

return [{ json: {
  // The same enquiry sent twice on one day counts once. Send your own "id" if your form has one.
  enquiry_id: text(body.id, 100) || [now.toISODate(), enquiry.email.toLowerCase(), enquiry.message.slice(0, 100)].join('|'),
  ...enquiry,
  priority: spam ? 'none' : score >= 4 ? 'high' : score >= 2 ? 'normal' : 'low',
  reasons: spam ? 'looks like a sales pitch' : reasons.join(', ') || 'no strong signs',
  status: spam ? 'spam' : 'open',
  remind_at: remindAt.toUTC().toISO(),
  reminders: 0,
} }];
