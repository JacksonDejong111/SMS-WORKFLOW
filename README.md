# Calendar SMS Reminder

A small Node.js service that texts customers one hour before their appointment. It watches a Google Calendar, finds appointments coming up in the next hour, and sends each customer one SMS reminder through Twilio. It's built for appointment-based small businesses, where a missed appointment is lost revenue.

![Workflow diagram](docs/workflow-diagram.png)

## How it works

1. **Poll the calendar** every 5 minutes (or once, for a cron job) through the Google Calendar API.
2. **Find appointments starting 50 to 70 minutes from now.** The window is slightly wider than the poll interval, so nothing slips between checks.
3. **Read the customer's name and phone number** from the event title and description. Events with no phone number are skipped and logged, not dropped silently.
4. **Check SQLite for a reminder already sent** for that event ID, so no customer is texted twice even when the service restarts.
5. **Send the SMS through Twilio:** "Hi [name], this is a reminder that your appointment with [business] is in 1 hour at [time]. If you need to reschedule, please call [number]."
6. **Record the send** and clear records older than 7 days.

## Built for running unattended

- **`--dry-run` mode** logs every message it would send without texting anyone.
- **`/health` endpoint** reports uptime, last poll time and status, messages sent and errors.
- **Docker and Railway config** with a health check and automatic restart on failure.
- **Fails fast on setup errors:** the service refuses to start if any required credential is missing.

## Stack

Node.js · Google Calendar API (OAuth2) · Twilio · SQLite (sql.js) · Docker · Railway

## Running it

```bash
npm install
cp .env.example .env      # add Google and Twilio credentials
npm run auth              # one-time Google sign-in to get a refresh token
npm run dry-run           # log what would be sent, send nothing
npm start                 # run for real
```

Add the customer's number to each calendar event's description as `Phone: +1XXXXXXXXXX`.

Built by Jackson Dejong, Operations & Business Analytics, University of Oregon.
