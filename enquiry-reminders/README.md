# Never forget a website enquiry

An n8n workflow for freelancers and small agencies. It catches enquiries from your website's contact form, so none of them sits unanswered in your inbox.

1. **Score.** Filters obvious sales pitches, then scores each enquiry by budget, urgency and detail.
2. **Alert.** High priority enquiries reach your inbox at once.
3. **Remind.** If you haven't marked an enquiry as answered after 20 hours, you get an email. Two reminders at most, none at weekends.
4. **Stop.** Each email has a link. Open it, press the button, and the reminders stop.

No outside database, no AI and no paid service. It needs n8n and any email account with SMTP.

## Set up

1. Import [`enquiry-reminders.json`](enquiry-reminders.json) into n8n.
2. Run **Set up once** by hand. It creates a data table called `website_enquiries`.
3. Open **Settings** and fill in your email addresses and time zone. Copy the production URL of **Open answered link** into `answeredUrl`.
4. Add your SMTP credential to **Email high priority alert** and **Email reminder**.
5. Add a Header Auth credential to **New website enquiry**. Pick a header name and a long random value.
6. Publish the workflow.
7. Send enquiries from your website's server, never from the browser, or the key becomes public:

```bash
curl -X POST https://your-n8n.example.com/webhook/website-enquiry \
  -H "Content-Type: application/json" \
  -H "X-Your-Header: your-long-random-value" \
  -d '{"name":"Ana","email":"ana@example.com","budget":"8000","message":"We need a new shop before the end of January."}'
```

| Field | Needed | Notes |
|---|---|---|
| `name`, `email`, `message` | yes | |
| `budget` | no | One number. `$8,000` works, a range such as `2000-5000` does not |
| `id` | no | Your own ID for the enquiry. Without it, the same message from the same person on one day counts once |

## Good to know

- Opening the link in an email changes nothing until you press the button. Mail scanners open links by themselves, and that would stop your reminders.
- If a reminder can't be sent, it isn't counted, and the workflow tries again 30 minutes later.
- The table holds names, emails and messages. Delete old rows when you no longer need them, and mention the storage in your privacy policy.
- Keep your normal contact form email. This is a second pair of eyes, not a replacement.

## Change it

`score.js` holds the words and points, `due.js` decides which reminders go out. Edit them inside n8n, or change the files here and run `node build.mjs`.

Tested on n8n 2.39.6, self-hosted.
