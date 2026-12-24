require("dotenv").config();
const token = process.env.TELEGRAM_BOT_TOKEN;
const appUrl = (process.env.APP_URL || "").replace(/\/$/, "");
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
if (!token || !appUrl) {
  console.error("Set TELEGRAM_BOT_TOKEN and APP_URL in your environment first.");
  process.exit(1);
}
(async () => {
  const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      url: appUrl + "/api/bot/webhook",
      allowed_updates: ["message", "channel_post"],
      ...(secret ? { secret_token: secret } : {})
    })
  });
  const data = await response.json();
  if (!data.ok) throw new Error(data.description || "Telegram rejected webhook setup");
  console.log("Telegram webhook configured:", appUrl + "/api/bot/webhook");
})().catch(err => { console.error(err.message); process.exit(1); });
