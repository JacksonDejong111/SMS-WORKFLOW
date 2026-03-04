require("dotenv").config();

const http = require("http");
const logger = require("./logger");
const db = require("./db");
const calendar = require("./calendar");
const sms = require("./sms");

// ─── CLI flags ───────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const RUN_ONCE = args.includes("--once");

// ─── Config ──────────────────────────────────────────────────────────────────
const POLL_INTERVAL = (parseInt(process.env.POLL_INTERVAL_MINUTES, 10) || 5) * 60_000;
const LOOKAHEAD = (parseInt(process.env.LOOKAHEAD_MINUTES, 10) || 70) * 60_000;
const REMINDER_MIN = (parseInt(process.env.REMINDER_WINDOW_MIN, 10) || 50) * 60_000;

// ─── Health tracking ─────────────────────────────────────────────────────────
const HEALTH_PORT = parseInt(process.env.HEALTH_PORT, 10) || 8080;
const health = {
  startedAt: new Date().toISOString(),
  lastPollAt: null,
  lastPollStatus: null,
  totalSent: 0,
  totalErrors: 0,
};

function startHealthServer() {
  const server = http.createServer((req, res) => {
    if (req.url === "/health" && req.method === "GET") {
      const uptime = process.uptime();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        status: "ok",
        uptime: `${Math.floor(uptime / 3600)}h ${Math.floor((uptime % 3600) / 60)}m`,
        ...health,
      }));
    } else {
      res.writeHead(404);
      res.end();
    }
  });

  server.listen(HEALTH_PORT, () => {
    logger.info(`Health endpoint listening on :${HEALTH_PORT}/health`);
  });

  return server;
}

// ─── Validate required env vars ──────────────────────────────────────────────
function validateEnv() {
  const required = [
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "GOOGLE_REFRESH_TOKEN",
    "TWILIO_ACCOUNT_SID",
    "TWILIO_AUTH_TOKEN",
    "TWILIO_PHONE_NUMBER",
    "MY_NAME",
    "MY_PHONE_NUMBER",
  ];

  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    logger.error("Missing required environment variables", missing);
    logger.error("Copy .env.example to .env and fill in the values");
    process.exit(1);
  }
}

// ─── Core polling logic ──────────────────────────────────────────────────────
async function checkAndNotify() {
  const now = new Date();
  const windowStart = new Date(now.getTime() + REMINDER_MIN);
  const windowEnd = new Date(now.getTime() + LOOKAHEAD);

  logger.debug(
    `Poll: looking for events between ${windowStart.toISOString()} and ${windowEnd.toISOString()}`
  );

  let events;
  try {
    events = await calendar.getUpcomingEvents(windowStart, windowEnd);
  } catch (err) {
    logger.error("Failed to fetch calendar events", err.message);
    return;
  }

  let sent = 0;
  let skipped = 0;

  for (const event of events) {
    // Skip all-day events (no dateTime, only date)
    if (!event.startTime) {
      logger.debug(`Skipping all-day event: "${event.summary}"`);
      continue;
    }

    // Already notified?
    if (db.alreadyNotified(event.id)) {
      logger.debug(`Already notified for event: "${event.summary}" (${event.id})`);
      skipped++;
      continue;
    }

    // No phone number?
    if (!event.phone) {
      logger.warn(
        `No phone number found for event "${event.summary}" (${event.id}). ` +
          `Add "Phone: +1XXXXXXXXXX" to the event description.`
      );
      continue;
    }

    const body = sms.buildMessage(event);

    if (DRY_RUN) {
      logger.info(`[DRY RUN] Would send SMS to ${event.phone}: ${body}`);
    } else {
      try {
        await sms.send({ to: event.phone, body });
        logger.info(
          `Reminder sent to ${event.customerName} (${event.phone}) for ${event.startTime.toISOString()}`
        );
      } catch (err) {
        logger.error(
          `Failed to send SMS to ${event.phone} for event "${event.summary}"`,
          err.message
        );
        health.totalErrors++;
        continue; // Don't record — retry next poll
      }
    }

    // Record so we don't send again
    db.recordNotification({
      eventId: event.id,
      phone: event.phone,
      eventTime: event.startTime.toISOString(),
      customer: event.customerName,
    });
    sent++;
  }

  // Update health stats
  health.lastPollAt = new Date().toISOString();
  health.lastPollStatus = `${sent} sent, ${skipped} skipped, ${events.length} total`;
  health.totalSent += sent;

  logger.info(
    `Poll complete: ${events.length} event(s) found, ${sent} reminder(s) ${DRY_RUN ? "would be " : ""}sent, ${skipped} already notified`
  );
}

// ─── Graceful shutdown ───────────────────────────────────────────────────────
let pollTimer = null;
let healthServer = null;
let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`Received ${signal}, shutting down gracefully...`);

  if (pollTimer) clearInterval(pollTimer);
  if (healthServer) healthServer.close();
  db.close();
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

// ─── Main ────────────────────────────────────────────────────────────────────
async function main() {
  if (DRY_RUN) logger.info("Running in DRY RUN mode — no SMS will be sent");
  if (RUN_ONCE) logger.info("Running in single-execution mode (--once)");

  validateEnv();
  await db.init();
  calendar.init();

  if (!DRY_RUN) {
    sms.init();
  }

  // Run immediately
  await checkAndNotify();

  if (RUN_ONCE) {
    db.close();
    logger.info("Single run complete, exiting.");
    return;
  }

  // Start health endpoint for monitoring
  healthServer = startHealthServer();

  // Schedule recurring polls
  logger.info(
    `Polling every ${POLL_INTERVAL / 60_000} minute(s). Press Ctrl+C to stop.`
  );

  pollTimer = setInterval(async () => {
    try {
      await checkAndNotify();
    } catch (err) {
      logger.error("Unexpected error during poll cycle", err.message);
    }
  }, POLL_INTERVAL);
}

main().catch((err) => {
  logger.error("Fatal error", err);
  db.close();
  process.exit(1);
});
