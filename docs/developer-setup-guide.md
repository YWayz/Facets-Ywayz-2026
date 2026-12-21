# FACETS — local developer setup (registration branch)

For a developer running `feature/registration-implementation` on their own machine. It covers the database
changes (and how to apply them without risking real data), the settings you must supply, and where to find every
screen.

## 0. The one thing to know first

The Angular app is **one app** that holds the public site, the admin and the kiosk. The old screens were kept and the
new ones were added next to them, so **opening `http://localhost:4200` shows the OLD landing page.** The new screens
are only reachable by typing their URL (table in section 4).

---

## 1. Database — read this before running anything

### What changed in the schema

Four migrations were added (all dated `20261019…`, after the last old migration `20240821090833_Add_BlacklistTeamMembers`):

| Migration | What it does to the database |
|---|---|
| `AddPassTokenTable` | **Creates** table `PassToken` (revocation list for signed QR codes) |
| `AddRegistrationStatusAndPassTokenToVisitorRegistration` | **Adds two columns** to `VisitorRegistration`: `PassToken` (nullable) and `Status` (default `'Confirmed'`, so every existing registration stays confirmed and visible) |
| `AddKioskDeviceTable` | **Creates** table `KioskDevice` |
| `AddGateEventTable` | **Creates** table `GateEvent` |

Nothing is dropped, renamed, truncated or rewritten. The change is additive only. (The `Down` methods do drop the new
tables/columns — that is only used if someone explicitly rolls a migration back.)

### The app never changes the database by itself

There is no auto-migrate on startup. The database changes only when somebody runs `dotnet ef database update` or runs
the SQL script below. Starting the API against an un-migrated database will not fix it — it will throw errors on the new tables.

### Rule: never point your local run at the production database

Use a local SQL Server / SQL Express database. If you need real-looking data, **restore a backup of the database into
your local SQL Server** and work on that copy. Do not put the production connection string in your user-secrets or
`appsettings`.

### Applying the changes — two ways

**Option A — SQL script (recommended; you can read it first).**
[docs/sql/registration-migrations.sql](sql/registration-migrations.sql) is generated from the four migrations and is
*idempotent*: it checks `__EFMigrationsHistory` and skips anything already applied, so running it twice is harmless.
Open it in SSMS / Azure Data Studio, check the target database name in the toolbar, and run it. It contains only
`CREATE TABLE`, `CREATE INDEX`, `ALTER TABLE … ADD` and inserts into `__EFMigrationsHistory`.

From the command line: `sqlcmd -S .\SQLEXPRESS -d <YourDb> -E -C -I -b -i docs\sql\registration-migrations.sql`.
The **`-I`** flag is required (the script creates a filtered index, which needs `QUOTED_IDENTIFIER` on); without it
the run stops half-way. It is safe to re-run with `-I` afterwards.

**Option B — EF command** (local databases only):

```powershell
dotnet tool install --global dotnet-ef        # once, if not installed
cd <repo root>
dotnet ef database update -p Facets.Persistence -s Facets.Api
```

This uses the connection string the API is configured with (section 2), so check that first.

### Before you apply it (any database): check where it is at

```sql
SELECT TOP 5 MigrationId FROM __EFMigrationsHistory ORDER BY MigrationId DESC;
```

The newest row should be `20240821090833_Add_BlacklistTeamMembers` (or one of the four `20261019…` ones if already applied).
If it is something older, the database is behind the old code as well — stop and ask, because the script only covers
the four new migrations.

### Applying to a shared test / UAT / production database

Not a developer task for this guide. Take a backup first, run the SQL script during a quiet period, and re-run the
`SELECT` above to confirm the four `20261019…` rows exist. To undo, restore the backup — do not hand-write `DROP`
statements.

---

## 2. Settings you must provide (nothing here goes in git)

The API reads the connection string and signing key from **user-secrets** (the project already has a `UserSecretsId`).

```powershell
cd Facets.Api
dotnet user-secrets set "ConnectionStrings:MSSQLDbConnection" "Server=localhost\SQLEXPRESS;Initial Catalog=FacetsDb;Integrated Security=true;MultipleActiveResultSets=True;TrustServerCertificate=True;"
dotnet user-secrets set "PassTokenConfig:SigningKey" "<any random string, 48+ characters>"
```

Adjust the server/database name to your own machine. The signing key signs the QR passes. Without it, registration,
the pass page and the gate fail with a server error. Use a different value from every other environment.

Two more things the API needs locally (neither is in `appsettings`; Azure supplies them in production):

```powershell
# 1. Assocify (member lookup). The API builds an HTTP client from this URL, so an empty value makes every
#    kiosk/registration call return 500 ("Invalid URI: The URI is empty"). A real call is made when a visitor
#    registers, so point it at the real service, or at a local stub that answers {"memberAvailable": false}.
dotnet user-secrets set "Assocify:BaseURL" "http://127.0.0.1:5999/"
dotnet user-secrets set "Assocify:TenantId" "0"

# 2. Storage emulator (pass PDFs / photos are stored in blob storage; the dev setting is UseDevelopmentStorage=true)
npm install -g azurite     # once
azurite --silent --location .azurite
```

If Azurite is not running, paying for a registration fails after the payment step with
`No connection could be made ... 127.0.0.1:10001`.

**Test data:** the seeded sample event has past dates and free passes. For a useful local test, make sure the event is
`Active`, its registration window and event days are in the future (or today, to test the gate), at least one pass is
chargeable, and a counter of type Registration+Payment exists for the event (the kiosk needs one).

Already set in `appsettings` (leave as they are for local work):

| Setting | Value | Meaning |
|---|---|---|
| `PaymentGateway:Provider` | `Fake` | Payments go to a built-in fake gateway page — no real card needed. `OnePay` is the real one. |
| `KioskSecurity:RequireDeviceAuth` | `false` | Kiosk needs no provisioning (section 4). Set `true` in Azure before go-live. |
| `PassOtp:DevBypassEnabled` (Development file) | `true`, code `000000` | In Development, the mobile/email OTP step accepts `000000`. |
| `PassTokenConfig:Issuer` / `Audience` | `facets` / `facets-pass` | Leave. |
| `PublicSite:BaseUrl` | empty | Front-end address used for the pass link inside emails. Empty = no link in the email. Set `http://localhost:4200` to try the link locally. |

---

## 3. Run it

**API** — use the **https** profile (the UI is hard-wired to `https://localhost:7160`):

```powershell
dotnet dev-certs https --trust      # once
cd Facets.Api
dotnet run --launch-profile https   # http://localhost:5095 does NOT work with the UI
```

Swagger opens at `https://localhost:7160/swagger`.

**UI** (Angular 16; use Node 18):

```powershell
cd FacetsUI
npm install      # once
npm start        # serves http://localhost:4200
```

Open the UI at `http://localhost:4200` exactly (not `127.0.0.1`) — the API's CORS rule expects that origin.
The API address is in `FacetsUI/src/environments/environment.ts` (`baseEndPoint`).

The **Functions app** (`Facets.FunctionApp.CP`) is a separate project. You do **not** need it to register and see a
pass. You only need it for sending emails, the OnePay webhook and scheduled cleanup jobs.

---

## 4. Where to find everything

| What | URL | Notes |
|---|---|---|
| Landing page | `/` | Its Register button opens the registration wizard. |
| Old registration form | `/visitor/register` | Removed. The address now redirects to `/register`. |
| **New public registration (online)** | **`/register`** | The new wizard. Pick an event, details, OTP (`000000`), pass category, pay. |
| **New pass / payment success page** | `/registration/payment-success?invoiceId=<id>` | You land here automatically after paying. Shows the QR and a PDF download. |
| Fake payment page | opened automatically | Only exists when `PaymentGateway:Provider` is `Fake` and the API is in Development. |
| Login | `/login` | Use an admin user that exists in your database. |
| Old admin | `/admin` | The original admin, wired to the real API. |
| **New admin (redesign)** | **`/admin-redesign`** | Mostly **sample data, no backend**, for design review. It has no login guard. |
| **Gate entry/exit scan** | **`/admin-redesign/gate`** | Real API. **Log in at `/login` first** (the page needs your session). Only exists under `/admin-redesign`. |
| **Self-registration kiosk** | **`/kiosk`** | Full-screen self-serve registration: pass type → details → ID → photo → payment → badge prints. No setup needed in open mode (below). |
| Counter badge printing | `/admin/visitor/pass-generation` | Old admin screen, now prints the signed-token QR. |

### The kiosk needs no setup (open mode)

`/kiosk` is just a web page: open it in any browser and the idle screen appears. There is no provisioning code and
no device to create. The server decides which event and counter the kiosk uses:

- **Development (your machine):** the newest *Active* event and its first counter of type Registration+Payment or
  Payment-only. Make sure your local database has an active event with such a counter, or the kiosk shows
  "Registration is unavailable" with the reason.
- **Anywhere else:** you must set `KioskSecurity__EventId` and `KioskSecurity__CounterId` explicitly.

Kiosk revenue is reported under that counter. Because there is no device token in open mode, outside Development the
server also **disables staff-assist payment and the fake card terminal**. Real kiosk payments need the PAYable
terminal (`KioskTerminalSettings__Provider = PayableEcr`, see `docs/payable-kiosk-terminal.md`) once it is connected.

### Turning kiosk protection on (before go-live)

The device protection is still in the code, just switched off. To enforce it, set on the API:

```
KioskSecurity__RequireDeviceAuth=true
```

Then every kiosk must be provisioned. There is no admin screen for this; it is done in Swagger. Call the security
`authenticate` endpoint with an admin's credentials, click **Authorize**, paste the token, then:

1. `POST /api/events/{eventId}/kiosk-devices` with `{ "name": "Kiosk 1", "registrationCounterId": "<counter id>" }` → the
   response contains a **one-time provisioning code** (shown only once).
2. Open `/kiosk` on that PC and enter the code. The browser keeps a device token and goes to the idle screen.
3. `GET` the same URL lists devices; `PUT …/{deviceId}/revoke` disables one.

A kiosk that already holds a valid device token keeps working in either mode.

> **Production warning:** the default is `RequireDeviceAuth = false`. If the Azure setting is missing, the kiosk
> endpoints are open to the internet (with staff-assist and the fake terminal blocked, and an explicit event +
> counter required). The API logs a warning at startup when this is the case. Set the value deliberately.

---

## 5. What does NOT work locally

- **Pass emails** — no SMTP password on a dev machine. The registration still completes; the email step is skipped/logged.
- **Real card payments** — use the `Fake` gateway. `OnePay` needs real credentials and a public webhook URL.
- **Kiosk card terminal** — a placeholder; the kiosk uses the fake terminal (which approves instantly, in Development only). Silent badge printing also needs Chrome `--kiosk-printing` (see the kiosk doc).
- **Scanning the emailed PNG with the gate on another environment** — tokens are signed per environment. A QR
  created locally only validates against a local API using the same signing key.

---

## 6. If something is broken

| Symptom | Likely cause |
|---|---|
| Site opens but looks like the old one | You are on `/`. Go to `/register` (section 4). |
| Browser console: CORS error / "net::ERR_CONNECTION" | API not running on `https://localhost:7160`, or UI not opened on `http://localhost:4200`. Start the API with `--launch-profile https` and trust the dev cert. |
| API returns 500 on `/register`, pass or gate | `PassTokenConfig:SigningKey` not set (section 2). |
| `Invalid object name 'PassToken'` / `'KioskDevice'` / `'GateEvent'` or `Invalid column name 'Status'` | Migrations not applied to the database the API is using (section 1). |
| `/register` says "No event is open for registration right now" | `/register` picks its own event: `?event=<id>` in the link, else the one stored in the browser, else the first public event whose registration window is open (it is then stored as `localStorage.SelectedEventId`). Check the event is Active, published to the public site, and today is inside its registration window. |
| Checkout says "already registered with a different mobile number" | The NIC/passport already exists with another phone number. A returning visitor must verify the same number; otherwise the help desk must correct the record. |
| Checkout says "unfinished registration for a different pass type" | An earlier unpaid checkout for the same visitor and event used another pass type. It is released ~30 minutes after it was started (cleanup timer, Functions app); locally, change its `Status` to `Abandoned` or delete it. Same pass type resumes the existing invoice. |
| 500 with `Invalid URI: The URI is empty` in the API log | `Assocify:BaseURL` is not set (section 2). |
| 500 after paying, `127.0.0.1:10001` refused | Azurite (storage emulator) is not running (section 2). |
| `CREATE INDEX failed ... QUOTED_IDENTIFIER` running the SQL script | Run `sqlcmd` with `-I` (section 1). |
| `Cannot open database` / login failed | The `MSSQLDbConnection` user-secret points at a database that does not exist on your machine. |
| OTP never arrives | Expected locally. Enter `000000` (API must run in Development — the launch profiles already do this). |
| `/admin-redesign/gate` shows an error or empty page | You are not logged in. Log in at `/login`, then reload the page. |
| `/kiosk` says "Registration is unavailable" | Open mode could not find an Active event with a counter (Development), or `KioskSecurity__EventId`/`CounterId` are not set (elsewhere). The page shows the reason. |
| 403 on counter badge print or gate scan | Your user's role lacks the pass-generation / verification permission. Ask an admin to grant it under Role management. |
