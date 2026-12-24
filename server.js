require("dotenv").config();
const express = require("express");
const cors = require("cors");
const TelegramBot = require("node-telegram-bot-api");
const { Readable } = require("node:stream");
const path = require("node:path");

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
const allowedOrigins = (process.env.CORS_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
app.use(cors({ origin: (origin, cb) => {
  if (!origin || !allowedOrigins.length || allowedOrigins.includes(origin)) return cb(null, true);
  cb(new Error("Origin not allowed by CORS"));
}, methods: ["GET", "POST", "OPTIONS"] }));

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const SOURCE_CHAT = process.env.TELEGRAM_CHAT_ID;
const redisReady = !!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
const INDEX_KEY = "naijabeats:tracks:v1";
let memoryTracks = [];
let bot;
if (TOKEN) bot = new TelegramBot(TOKEN, { polling: false });

async function redis(command) {
  if (!redisReady) return null;
  const response = await fetch(process.env.UPSTASH_REDIS_REST_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(command)
  });
  if (!response.ok) throw new Error("Persistent track store unavailable");
  const data = await response.json();
  return data.result;
}
async function getTracks() {
  if (!redisReady) return memoryTracks;
  try { return JSON.parse((await redis(["GET", INDEX_KEY])) || "[]"); }
  catch (e) { console.error("Track index read failed:", e.message); return []; }
}
async function saveTracks(tracks) {
  if (redisReady) await redis(["SET", INDEX_KEY, JSON.stringify(tracks)]);
  else memoryTracks = tracks;
}
function audioTrack(message) {
  const audio = message.audio || message.document;
  if (!audio) return null;
  const mime = (audio.mime_type || "").toLowerCase();
  const name = (audio.file_name || "").toLowerCase();
  const isAudio = !!message.audio || mime.startsWith("audio/") || /\.(mp3|ogg|oga|m4a|aac|flac|wav)$/i.test(name);
  if (!isAudio) return null;
  const raw = (audio.title || audio.file_name || message.caption || "Untitled track").replace(/\.[^.]+$/, "");
  const parts = raw.split(" - ");
  return {
    fileId: audio.file_id,
    uniqueId: audio.file_unique_id,
    title: (parts.length > 1 ? parts.slice(1).join(" - ") : parts[0]).trim(),
    artist: (audio.performer || (parts.length > 1 ? parts[0] : "Unknown artist")).trim(),
    genre: "Afrobeats",
    duration: audio.duration || 0,
    mimeType: mime || "audio/mpeg",
    fileName: audio.file_name || raw,
    chatId: String(message.chat.id),
    messageId: message.message_id,
    addedAt: new Date().toISOString()
  };
}
async function indexMessage(message) {
  if (SOURCE_CHAT && String(message.chat.id) !== String(SOURCE_CHAT)) return;
  const track = audioTrack(message);
  if (!track) return;
  const tracks = await getTracks();
  if (!tracks.some(t => t.uniqueId === track.uniqueId)) {
    tracks.unshift(track);
    await saveTracks(tracks.slice(0, 2000));
    console.log("Indexed:", track.artist, "-", track.title);
  }
}
function matchTrack(tracks, query) {
  const q = query.toLowerCase().trim();
  return tracks.find(t => `${t.title} ${t.artist} ${t.genre}`.toLowerCase().includes(q));
}
const queues = new Map();
const playingMessages = new Map();
async function removeCurrentAudio(chatId) {
  const messageId = playingMessages.get(String(chatId));
  if (!messageId) return;
  playingMessages.delete(String(chatId));
  try { await bot.deleteMessage(chatId, messageId); } catch (e) { console.warn('Could not remove previous audio message:', e.message); }
}
async function sendNext(chatId) {
  const queue = queues.get(String(chatId)) || [];
  const next = queue.shift();
  queues.set(String(chatId), queue);
  if (!next) return;
  try {
    const sent = await bot.sendAudio(chatId, next.fileId, {
      title: next.title, performer: next.artist,
      caption: `🎵 NaijaBeats: ${next.artist} — ${next.title}`
    });
    playingMessages.set(String(chatId), sent.message_id);
  } catch (e) {
    await bot.sendMessage(chatId, `Couldn't send that track: ${e.message}`);
  }
}
async function handleUpdate(update) {
  if (update.channel_post) await indexMessage(update.channel_post);
  if (update.message) {
    const msg = update.message;
    if (msg.chat && msg.chat.type !== "private" && msg.audio) await indexMessage(msg);
    const text = (msg.text || "").trim();
    if (!text.startsWith("/") || !bot) return;
    const [commandRaw, ...rest] = text.split(/\s+/);
    const command = commandRaw.split("@")[0].toLowerCase();
    const query = rest.join(" ").trim();
    const chatId = msg.chat.id;
    if (command === "/start" || command === "/help") {
      return bot.sendMessage(chatId, "🇳🇬 Welcome to NaijaBeats!\n/play <song> — find and send a track\n/stop — clear the pending queue\n/skip — skip to the next queued track\n/list — show available tracks", { reply_to_message_id: msg.message_id });
    }
    if (command === "/list") {
      const tracks = await getTracks();
      return bot.sendMessage(chatId, tracks.length ? "🎶 NaijaBeats library:\n" + tracks.slice(0, 25).map((t,i) => `${i+1}. ${t.artist} — ${t.title}`).join("\n") : "No tracks indexed yet. Post audio files in the configured source channel.");
    }
    if (command === "/stop") {
      queues.set(String(chatId), []);
      await removeCurrentAudio(chatId);
      return bot.sendMessage(chatId, "⏹️ NaijaBeats queue stopped and its latest audio post was removed where Telegram permissions allow. This does not control voice chats or audio already downloaded by members.");
    }
    if (command === "/skip") {
      await removeCurrentAudio(chatId);
      const queue = queues.get(String(chatId)) || [];
      if (!queue.length) return bot.sendMessage(chatId, "⏭️ No queued track. Use /play <song name>.");
      await bot.sendMessage(chatId, "⏭️ Next track…");
      return sendNext(chatId);
    }
    if (command === "/play") {
      if (!query) return bot.sendMessage(chatId, "Usage: /play song name");
      const tracks = await getTracks();
      const found = matchTrack(tracks, query);
      if (!found) return bot.sendMessage(chatId, `No match for “${query}”. Try /list.`);
      const queue = queues.get(String(chatId)) || [];
      queue.push(found);
      queues.set(String(chatId), queue);
      if (queue.length > 1) return bot.sendMessage(chatId, `Added to queue: ${found.artist} — ${found.title}`);
      return sendNext(chatId);
    }
  }
}
app.get("/api/health", (req,res) => res.json({
  ok: true, service: "NaijaBeats", botConfigured: !!TOKEN,
  sourceConfigured: !!SOURCE_CHAT, persistentIndex: redisReady,
  note: redisReady ? "Persistent Redis index enabled" : "Memory-only index: use Upstash Redis for reliable Vercel persistence"
}));
app.get("/api/tracks", async (req,res) => {
  const tracks = await getTracks();
  const q = (req.query.q || "").toString().toLowerCase();
  const genre = (req.query.genre || "").toString().toLowerCase();
  const filtered = tracks.filter(t => (!q || `${t.title} ${t.artist} ${t.genre}`.toLowerCase().includes(q)) && (!genre || t.genre.toLowerCase() === genre));
  res.json({ tracks: filtered.map(({fileId, ...t}) => ({ ...t, fileId })), total: filtered.length });
});
app.get("/api/stream/:fileId", async (req,res) => {
  if (!bot) return res.status(503).json({ error: "Telegram bot token is not configured." });
  try {
    const tracks = await getTracks();
    const track = tracks.find(t => t.fileId === req.params.fileId);
    if (!track) return res.status(404).json({ error: "Track not found in the library." });
    const file = await bot.getFile(req.params.fileId);
    const fileUrl = `https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`;
    const headers = {};
    if (req.headers.range) headers.Range = req.headers.range;
    const upstream = await fetch(fileUrl, { headers });
    if (!upstream.ok && upstream.status !== 206) return res.status(upstream.status).json({ error: "Telegram could not provide this audio file." });
    res.status(upstream.status);
    res.setHeader("Content-Type", track.mimeType || "audio/mpeg");
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "private, max-age=300");
    for (const h of ["content-length", "content-range"]) if (upstream.headers.get(h)) res.setHeader(h, upstream.headers.get(h));
    if (upstream.body) Readable.fromWeb(upstream.body).pipe(res);
    else res.end();
  } catch (e) { console.error("Stream error:", e.message); if (!res.headersSent) res.status(502).json({ error: "Audio streaming failed. Check Telegram file size and bot configuration." }); }
});
app.post("/api/bot/webhook", async (req,res) => {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret && req.get("x-telegram-bot-api-secret-token") !== secret) return res.sendStatus(401);
  res.sendStatus(200);
  try { await handleUpdate(req.body || {}); } catch (e) { console.error("Webhook processing error:", e.message); }
});
app.use(express.static(path.join(__dirname, "public")));
if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => console.log(`NaijaBeats listening on http://localhost:${port}`));
  if (bot && SOURCE_CHAT) console.log("Telegram bot ready for webhook updates. Run npm run set-webhook after deployment.");
}
module.exports = app;
