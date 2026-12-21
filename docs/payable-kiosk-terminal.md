# PAYable card terminals for the kiosks

The kiosks take card payments on a **PAYable terminal** (Wiseasy P5SE running PAYable's app). Each kiosk has its own terminal. The payment is
started and followed **on the server**: the kiosk page only calls our API, the API talks to PAYable. The kiosk page never connects to a terminal.

Source: PAYable ECR documentation, <https://ecr-git-demo.payable.lk/> (we use the "WAN" mode: our server talks to PAYable's ECR network, which
passes each request to the terminal named by its serial number).

## How a payment goes

1. The visitor chooses "pay by card" on the kiosk. The kiosk calls `POST api/kiosk/registrations/{invoiceId}/terminal/start`.
2. The API sends `{"terminal":"<serial>","endpoint":"PAYMENT","method":"CARD","amount":3000,"id":<n>,"order_tracking":"<invoice reference>"}` to PAYable.
3. The terminal asks the visitor to tap, insert or swipe the card (and enter a PIN if needed).
4. The terminal answers `STATUS_SUCCESS` (approval code, card type, masked card number, ids) or a failure. The kiosk polls
   `GET api/kiosk/registrations/{invoiceId}/terminal/{sessionId}/status`.
5. On approval the invoice is marked paid. The **approval code** is stored as the payment reference and the **last four digits** of the card on the payment.

Cancel sends `{"terminal":"<serial>","endpoint":"STOP"}`. A payment left open longer than `PaymentTimeoutSeconds` is stopped and shown as timed out.

## Settings (Azure app settings on the API)

| Setting | Meaning |
|---|---|
| `KioskTerminalSettings__Provider` | `PayableEcr` for the real terminals. Anything else uses the fake terminal (test copies). |
| `KioskTerminalSettings__PayableEcr__Url` | `ws://ecr.payable.lk` (default). |
| `KioskTerminalSettings__PayableEcr__Token` | The token PAYable issues for us. **A secret.** Never put it in git. |
| `KioskTerminalSettings__PayableEcr__PosName` | Our name on their network, for example `FACETS-KIOSK`. Must be unique and stable (see below). |
| `KioskTerminalSettings__PayableEcr__PaymentTimeoutSeconds` | Default 120. |
| `KioskTerminalSettings__PayableEcr__Terminals__0__DeviceId` | The kiosk's device id (see below). |
| `KioskTerminalSettings__PayableEcr__Terminals__0__Serial` | The terminal's serial number, for example `PP35271812000161`. |
| `KioskTerminalSettings__PayableEcr__Terminals__0__AuthCode` | The one-time authorisation code shown in the terminal's ECR app (needed the first time only). |

Repeat `Terminals__1__...` and `Terminals__2__...` for the other kiosks.

### Three kiosks, three terminals

Each kiosk must be **provisioned as its own device** (`KioskSecurity__RequireDeviceAuth` on, then provision each kiosk with its one-time code). In open mode every kiosk
shares one identity, so they could not be told apart and would all use the same terminal.

To find a kiosk's device id: open the kiosk, or call `GET api/kiosk/me` with that kiosk's token. The `deviceId` it returns goes into `Terminals__n__DeviceId`.
A terminal with no `DeviceId` serves every kiosk that has no terminal of its own (useful for a one-kiosk site).

## Going live: checklist

1. PAYable gives us a **test token**, our POS name and the terminals' serial numbers and auth codes. Put them in app settings (not in git).
2. Set `Provider=PayableEcr`, the url, token, POS name and the terminals. Restart the API.
3. Make a test payment on each kiosk with a PAYable test card. Check: the visitor gets the pass, and the payment shows the approval code and last four digits.
4. Test the unhappy paths: decline, cancel at the kiosk, walk away (time-out), terminal switched off, terminal with no internet.
5. Ask PAYable for the live token and switch the setting.

## Things to know

- **One connection, one instance.** PAYable refuses a second connection with the same POS name (HTTP 429). The API keeps a single connection, so run **one API instance**
  (or give each instance its own POS name and authorise it on every terminal). A message in the log says "already connected" if this happens.
- **Session state is in memory.** If the API restarts during a payment, the outcome is unknown and the kiosk reports a time-out. Staff can then use the staff-assist
  payment. After a restart, look at the PAYable terminal's receipt or the PAYable portal before charging again.
- **Approved after cancel or time-out.** If the card is charged just as the kiosk gives up, the API logs an **error**: "PAYable terminal ... APPROVED payment ... after the kiosk had cancelled or timed out it. Reconcile it by hand."
  Search the log for that sentence. Do not ignore it: the visitor has paid.
- **`ws://` is not encrypted.** PAYable's published address is plain `ws://`. We have asked whether `wss://` is available. Change `Url` when it is.
- **Receipts** print on the terminal. The badge prints on the kiosk's own printer, as before.

## Testing without a terminal

`tests/Facets.Infrastructure.Tests` runs the terminal code against a stand-in for PAYable's server (approval, decline, first-time authorisation, wrong auth code, cancel,
time-out, two kiosks at once, wrong token, duplicate POS name, a late approval). Run it with `dotnet test tests/Facets.Infrastructure.Tests`.

It proves our side of the protocol as PAYable documents it. It does **not** replace a test on the real terminal: message details that the documentation does not cover
(for example exactly how a cancel is answered) have to be confirmed on the P5SE.
