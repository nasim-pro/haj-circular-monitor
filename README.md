# Haj, MP UBLP & UPPSC Alerts

Daily monitors that send WhatsApp alerts for:

- New Haj Committee of India circulars (2026+)
- New MP UBLP university exam/admission notifications (2026+)
- New Uttar Pradesh Public Service Commission (UPPSC) notifications (2026+)

## Requirements

- Node.js 20+
- A WhatsApp account linked to the device that runs the monitor

## Setup

```bash
npm install
cp .env.example .env
```

Edit `.env` and set `WHATSAPP_NUMBER` to the number that should receive the
alerts.

On the first run, scan the QR code printed in the terminal with WhatsApp
(**Linked Devices → Link a device**). The session is stored in `src/auth/` and
is intentionally ignored by git.

## Run

```bash
npm run check
```

The first run for each source stores the current newest item as a baseline and
does not send old notifications. After that, only new items are sent.

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `WHATSAPP_NUMBER` | required | Recipient phone number, including country code. |
| `NOTIFY_ALL_NEW` | `true` | Send one message per new Haj circular instead of only the newest. |
| `REQUEST_TIMEOUT_MS` | `30000` | HTTP timeout for scraping requests. |

## State

Seen items are stored in `data/`:

- `last-circular.json`
- `last-mpublp-notification.json`
- `last-uppsc-notification.json`

These files are ignored by git.

## Cron

Example daily run at 11:00:

```cron
0 11 * * * cd /path/to/haj-circular-monitor && npm run check >> haj-circular-monitor.log 2>&1
```

## WhatsApp reconnect behaviour

The WhatsApp client retries a failed connection at most **3 times** before
giving up and exiting non-zero, so a bad session cannot cause an endless
reconnect loop.
