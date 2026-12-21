# FACETS Self-Registration Kiosk — Windows Setup

Written for the IT technician provisioning a kiosk PC. This covers the Windows + Chrome
configuration for the touchscreen self-registration kiosk (`/kiosk`) and silent badge printing.
It does not cover the card terminal, which is wired separately once PAYable PRO is available.

## Hardware assumptions

- Windows 10/11 PC with a touchscreen.
- A card/badge printer installed and set as the **Windows default printer**.
- Network access to the FACETS web app.
- (Later) a PAYable PRO card terminal — until then the kiosk uses the fake terminal / staff-assist.

## 1. Open the kiosk page

The kiosk is just a web page: open `https://<your-facets-host>/kiosk` in Chrome. There is no per-device
provisioning step while the server's `KioskSecurity__RequireDeviceAuth` setting is off (the default).

> The server picks the event and counter (`KioskSecurity__EventId` / `KioskSecurity__CounterId`); kiosk revenue
> is reported under that counter. If `RequireDeviceAuth` is turned on, each kiosk must first be provisioned with a
> one-time code created through the API (Swagger) - see `docs/developer-setup-guide.md`.

## 2. Chrome launch flags

Launch Chrome in kiosk mode with silent printing enabled:

```
"C:\Program Files\Google\Chrome\Application\chrome.exe" ^
  --kiosk "https://<your-facets-host>/kiosk" ^
  --kiosk-printing ^
  --disable-pinch ^
  --overscroll-history-navigation=0 ^
  --no-first-run ^
  --disable-features=TranslateUI ^
  --user-data-dir="C:\FacetsKiosk\ChromeProfile"
```

- `--kiosk` — full-screen, no address bar or tabs.
- `--kiosk-printing` — **prints silently to the default printer with no print dialog** (this is what makes
  the badge print automatically on success). The kiosk calls `window.print()`; the badge is laid out with
  CSS `@page` for the card size.
- `--overscroll-history-navigation=0` — disables swipe-to-go-back (the kiosk flow is forward-only anyway).
- `--user-data-dir` — a dedicated Chrome profile for the kiosk (isolates its storage from other browsing).

## 3. Default printer + badge size

- Set the badge printer as the **Windows default** (Settings → Bluetooth & devices → Printers &
  scanners → turn **off** "Let Windows manage my default printer", then set the badge printer default).
- The badge layout targets the card size via CSS `@page`. If your printer uses a non-standard card
  size, set the printer's default paper size to match; `--kiosk-printing` uses the printer's defaults.
- Do a test print from the kiosk success screen and confirm the QR scans with a handheld reader at the
  printed size before going live.

## 4. Auto-start on boot (optional but recommended)

Create a shortcut with the full command line above and place it in the Startup folder:

```
shell:startup   →   paste a shortcut to the Chrome kiosk command
```

Or use Task Scheduler (trigger: At log on; action: the Chrome command) for more control (e.g. restart on crash).

## 5. Locking the PC down (recommended)

- Use a dedicated local Windows user that auto-logs-in and can only run the kiosk.
- Disable the on-screen keyboard's system keys, Alt-Tab, and Win key via an assigned-access / kiosk
  policy if available (Windows **Assigned Access** can pin Chrome as a single-app kiosk).
- Physically secure the PC; the card terminal connects separately.

## 6. Privacy between visitors

The web app already clears all visitor data (form fields, the captured ID photo and selfie, and the
in-memory state) on a **90-second inactivity timeout** and after each completed registration — nothing
from one visitor remains on screen for the next. No extra OS configuration is needed for this, but keep
the dedicated Chrome profile so cached form data never crosses sessions.

## 7. What still needs the real hardware/credentials

- **Card payment:** the PAYable terminal integration is built (see `docs/payable-kiosk-terminal.md`) but not yet tested on a real P5SE. Until it is switched on, the kiosk uses the fake terminal
  (auto-approves in dev) or the **staff-assist** fallback (a staff member keys the approval reference).
- Confirm the printed badge QR scans reliably at the gate with your handheld scanner (see the QR
  error-correction note from the pass-token work — level M at the current token size).
