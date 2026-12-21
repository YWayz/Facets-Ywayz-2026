# Re-sending the registration email to foreign buyers (one-off, after go-live)

## Why
Registrations made on the old system received the old email: the old template, a QR code the new gate cannot read, and no buyer flyer. This tool sends each of them
the **new** registration email: new template, a **new signed QR code**, the FACETS VIP Buyer Programme and the flyer (`facets-buyer-privileges.pdf`) attached.
The email opens with "Thank you for registering for FACETS SRI LANKA 2027. Here is your updated entry pass." and "Please use the QR code in this email at the entrance." (the normal registration email keeps "Congratulations!").

## What it does, and what protects you
- **Endpoint:** `POST /api/pass-reissue` (super admin only; send the usual `Authorization: Bearer <token>` and `x-facets-event-id: <event id>` headers).
- **Foreign Buyer registrations only.** There is no option to include local visitors or team members. **No SMS** is sent.
- **Dry run is the default.** With no body (or `{"dryRun": true}`) nothing is changed and nothing is sent. It only lists who would receive an email.
  Add `"showFullEmails": true` to see the full addresses (otherwise they are masked, e.g. `j***@g***.com`).
- **A real send needs three things:** `"dryRun": false`, `"confirm": true` **and** `"bccAddress": "<your email>"`. Every email is blind-copied to that address, so you can see exactly what went out.
  The address is passed with the call; it is not stored in the code or the database.
- **Who is included:** Facets 2027 registrations that are Confirmed, not cancelled, of pass type **Foreign Buyer**, with a valid email address, **and no signed pass yet**
  (that means they were made on the old system). Registrations made after go-live already have a signed pass and the new email, so they are never included.
- **It cannot send twice.** A registration that has been re-issued now has a signed pass, so the next run skips it. To send to one again on purpose use
  `"includeAlreadyReissued": true` together with `"registrationIds": [...]`.
- **Safe order inside:** the signed pass is saved first, then the email is queued, so an email never carries a QR code that is not on record.
- **Batches:** at most 100 per call (`"limit"`), with a pause between emails (`"pauseMilliseconds"`, default 500) to respect the mail account's limits. One failure does not stop the others.
- **It refuses to send** if `PublicSite__BaseUrl` is not set (the emails would have no pass link).

## Before you run it (on the live system)
1. The release is deployed (web app **and** function app) and the function app is running with the SMTP settings, `PassTokenConfig__*`, `PublicSite__BaseUrl` (the emails are sent by the function app).
2. The smoke test email (a test registration to your own address) arrived with the new template and the flyer.
3. Your admin account is a super admin (the dry run answers 403 if not).
4. Pick a quiet moment. Tell the support team that foreign buyers will receive an updated email.

## Steps
**1. Dry run, and the recipient list.** See how many would be sent and who:
```
POST /api/pass-reissue
{ "showFullEmails": true, "limit": 100 }
```
Check `matched` (expect about the number of foreign buyers made on the old system) and read through `items` (name, email, outcome). Anything `Skipped` shows why (for example no valid email).
**Approve this list before anything is sent.**

**2. Test on one registration.** Send to one registration from the list (your BCC copy arrives too):
```
POST /api/pass-reissue
{ "dryRun": false, "confirm": true, "bccAddress": "<your email>", "registrationIds": ["<one id from the dry run>"] }
```
Check the email: new template, QR code visible, flyer attached, "Thank you for registering... Here is your updated entry pass" wording. Scan the QR code on the Gate Scan screen (it reads as Valid on an event day).

**3. Send the rest in batches.**
```
POST /api/pass-reissue
{ "dryRun": false, "confirm": true, "bccAddress": "<your email>", "limit": 50, "showFullEmails": true }
```
Repeat until `matched` is 0 on a dry run. Each response lists, per registration, `Queued`, `Skipped` or `Failed` with the reason.

**4. Confirm delivery, recipient by recipient.**
`Queued` only means the email was handed to the queue. The function app logs `Sent email to: <address> | Subject: Facets Sri Lanka - Your updated entry pass` for each one that the mail server accepted,
and `Failed sending email to: <address>` for each that was not (Application Insights, function app). Check every address from the list against those logs, and check the `email-queue-poison` queue is empty.
Your BCC copies are the second check.
- Failures: fix the cause (for example a bad address), then retry just those:
  `{ "dryRun": false, "confirm": true, "bccAddress": "<your email>", "registrationIds": ["<id>"], "includeAlreadyReissued": true }`.
  (A failed email after the pass was saved is exactly this case.)

## Also
- Counting only: run the dry run with `"limit": 1`; `matched` still shows the total.
- Do not run a real send on the test copy (v2) with real data: v2 sends real emails to the addresses on file.
