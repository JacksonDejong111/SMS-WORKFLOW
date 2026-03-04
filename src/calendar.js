const { google } = require("googleapis");
const logger = require("./logger");

let calendar;

/**
 * Initialize the Google Calendar client with OAuth2 credentials.
 */
function init() {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );

  oauth2Client.setCredentials({
    access_token: process.env.GOOGLE_ACCESS_TOKEN,
    refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
  });

  // Automatically refresh access tokens
  oauth2Client.on("tokens", (tokens) => {
    logger.debug("Google OAuth tokens refreshed");
    if (tokens.access_token) {
      oauth2Client.setCredentials(tokens);
    }
  });

  calendar = google.calendar({ version: "v3", auth: oauth2Client });
  logger.info("Google Calendar client initialized");
}

/**
 * Fetch events starting between `from` and `to`.
 * Returns a normalized array of appointment objects.
 */
async function getUpcomingEvents(from, to) {
  const calendarId = process.env.GOOGLE_CALENDAR_ID || "primary";

  logger.debug(`Fetching events from ${from.toISOString()} to ${to.toISOString()}`);

  const res = await calendar.events.list({
    calendarId,
    timeMin: from.toISOString(),
    timeMax: to.toISOString(),
    singleEvents: true,
    orderBy: "startTime",
  });

  const events = res.data.items || [];
  logger.debug(`Found ${events.length} event(s) in window`);

  return events.map(normalizeEvent);
}

/**
 * Extract customer name, phone, and timing from a calendar event.
 */
function normalizeEvent(event) {
  const summary = event.summary || "";
  const description = event.description || "";

  // Extract customer name: strip common prefixes like "Appointment - "
  const customerName = summary
    .replace(/^appointment\s*[-–—:]\s*/i, "")
    .trim() || "Customer";

  // Extract phone from description: "Phone: +1XXXXXXXXXX"
  const phoneMatch = description.match(/phone\s*:\s*(\+?\d[\d\s\-().]{7,})/i);
  const phone = phoneMatch ? phoneMatch[1].replace(/[\s\-().]/g, "") : null;

  // Also check extended properties as a fallback
  const extPhone =
    event.extendedProperties?.private?.customerPhone ||
    event.extendedProperties?.shared?.customerPhone ||
    null;

  const startRaw = event.start?.dateTime || event.start?.date;

  return {
    id: event.id,
    summary,
    customerName,
    phone: phone || extPhone,
    startTime: startRaw ? new Date(startRaw) : null,
    description,
  };
}

module.exports = { init, getUpcomingEvents };
