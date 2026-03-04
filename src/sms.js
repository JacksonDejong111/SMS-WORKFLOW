const twilio = require("twilio");
const logger = require("./logger");

let client;
let fromNumber;

function init() {
  client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  fromNumber = process.env.TWILIO_PHONE_NUMBER;
  logger.info("Twilio SMS client initialized");
}

/**
 * Build the reminder message for a customer.
 */
function buildMessage({ customerName, startTime }) {
  const myName = process.env.MY_NAME || "us";
  const myPhone = process.env.MY_PHONE_NUMBER || "";

  const timeStr = startTime.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  let msg =
    `Hi ${customerName}, this is a reminder that your appointment` +
    ` with ${myName} is in 1 hour at ${timeStr}.`;

  if (myPhone) {
    msg += ` If you need to reschedule, please call ${myPhone}.`;
  }

  return msg;
}

/**
 * Send an SMS. Returns the Twilio message SID on success.
 */
async function send({ to, body }) {
  const message = await client.messages.create({
    body,
    from: fromNumber,
    to,
  });

  logger.info(`SMS sent to ${to}`, { sid: message.sid });
  return message.sid;
}

module.exports = { init, buildMessage, send };
