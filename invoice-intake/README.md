# Read supplier invoices without letting mistakes through

An n8n workflow for small teams that type supplier invoices into a sheet. AI reads the PDF, then plain code checks what it read before anyone approves it.

1. **Read.** Upload a PDF, and the AI copies the supplier, number, dates, lines and totals.
2. **Check.** Code does every sum again and makes sure each number is really printed on the invoice. It also compares the invoice with the ones you already have.
3. **Ask.** You get an email with the PDF and a link. The page shows what was read and anything that looks wrong.
4. **Save.** You approve or reject. Only approved invoices go to your sheet.

It warns you about wrong totals, duplicates, future dates, a changed bank account and files that are not invoices. If something is wrong, you can't approve the invoice until you tick a box to say you checked it.

## Set up

1. Import [`invoice-intake.json`](invoice-intake.json) into n8n.
2. Run **Set up once** by hand. It creates a data table called `invoices`.
3. Fill in **Settings**. Copy the production URL of **Open review page** into `reviewUrl`.
4. Add your AI credential to **AI model**. It uses Claude Haiku 5.5, and you can swap in another model.
5. Add your SMTP credential to **Email for approval**. If the email step hangs, your host may block ports 465 and 587. Ask your mail provider for another port.
6. Choose an empty sheet in **Add to sheet** and turn that step on. The columns are made for you.
7. To collect invoices from a mailbox, add an IMAP credential to **Invoice by email** and turn it on. If you only use the form, set a password on it.
8. Publish, then try the files in [`samples`](samples/) before real invoices. Delete the test rows afterwards.

## What I tested

On n8n 2.39.6, self-hosted, with the 20 made-up invoices in `samples`:

- Seven full runs with Claude Haiku 5.5 read 18 or 19 of the 20 invoices perfectly. What went missing was a quantity, and once a unit price too. No amount or total was misread.
- I kept the full results of five of those runs. In all five, every invoice with a planted mistake was stopped or flagged.
- If a quantity or price is missing on a line, the approver now sees a note about it.
- In a separate test, reading cost about $0.0004 per invoice with Claude Haiku 5.5.

On 25 December 2026 I also tested the two optional steps, which are off when you import the workflow:

- **Invoice by email**, with a real IMAP mail server: two PDFs in one email, a PDF sent as an unnamed file type, a logo beside the PDF, and an email with no attachment.
- **Add to sheet**, with a real Google Sheet: an empty sheet gets its columns, invoice numbers keep their leading zeros, and a supplier name written as a formula stays plain text.
- When the sheet or the AI could not be reached, the approver was told to do that invoice by hand.

## Good to know

- It needs a PDF with real text. Scans and photos are sent to you to type in.
- The text of each invoice goes to the AI provider you choose.
- Opening the link in the email changes nothing until you press a button, because mail scanners open links by themselves. Anyone who has the link can approve, so don't forward the email.
- If the approval email fails three times, the invoice stays in the table as `waiting`. Add an error workflow in n8n so you hear about it.
- It checks that an invoice is consistent. It can't tell you whether you really ordered the goods.

## Change it

`checks.cjs` holds the checks and `page.cjs` the email and the approval page. Edit them, then run `node build.mjs`.
