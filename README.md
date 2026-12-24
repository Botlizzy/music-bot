# 🇳🇬 NaijaBeats — Telegram Music Bot & Web Player

A mobile-first Nigerian music library and web player powered by Telegram-hosted audio. Built with Node.js, Express, the Telegram Bot API and vanilla HTML/CSS/JS.

## Features
- Afrobeat-inspired responsive website with search, genre filters and persistent bottom HTML5 audio player.
- Telegram channel audio indexing for new MP3/OGG/audio posts.
- Group commands: `/play <song>`, `/stop`, `/skip`, `/list`, `/help`.
- Backend audio proxy: the bot token is never sent to browser JavaScript.
- Optional Upstash Redis persistence for serverless hosting.

## Telegram limitations to understand
- A normal Telegram Bot API bot cannot join/control group voice chats. `/play` sends the matching audio file into the group instead.
- Telegram's hosted Bot API `getFile` download endpoint is limited to 20 MB. The app proxies audio and supports HTTP byte ranges, but cannot bypass Telegram's limit. For larger files, use a self-hosted Telegram Bot API server or separate object storage/CDN.
- Bots cannot retrieve a channel's complete historical archive through the Bot API. Add the bot as an administrator and post/forward audio after webhook setup; new posts are indexed.
- Vercel functions are stateless. Configure Upstash Redis or the in-memory index can be lost between invocations. For continuous polling, deploy this Node app on an always-on Node host.

## Project structure
```
api/index.js             Vercel serverless Express entry
public/index.html        Website
public/style.css         Responsive Afrobeat UI
public/app.js            Search and HTML5 audio player
scripts/set-webhook.js   Telegram webhook setup
server.js                API, Telegram updates, indexing and stream proxy
.env.example             Environment variable template
vercel.json              Vercel routing/build configuration
```

## 1. Create your Telegram bot
1. Open [@BotFather](https://t.me/BotFather), send `/newbot`, choose a name/username and copy the token.
2. Create a private Telegram channel for the music library.
3. Add your bot to the channel as an **administrator** with permission to read channel posts.
4. Get the channel ID with a trusted ID bot such as [@userinfobot](https://t.me/userinfobot), or inspect an incoming channel update. Channel IDs commonly begin with `-100`.

## 2. Configure environment
Copy `.env.example` to `.env` and set:
- `TELEGRAM_BOT_TOKEN`: token from BotFather.
- `TELEGRAM_CHAT_ID`: source channel ID, e.g. `-1001234567890`.
- `APP_URL`: public HTTPS deployment URL.
- `TELEGRAM_WEBHOOK_SECRET`: long random secret.
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`: recommended persistent index.

Never commit `.env` or paste your token into public chats.

## 3. Run locally
Requires Node.js 20+.
```bash
npm install
cp .env.example .env
# Edit .env with your private values
npm start
```
Open http://localhost:3000. For Telegram webhooks, expose your local app through an HTTPS tunnel, set that URL as `APP_URL`, then run `npm run set-webhook`.

Post audio in the configured channel. New audio posts are indexed; existing history is not imported automatically.

## 4. Deploy on Vercel
1. Import this GitHub repository into Vercel (the existing project is already Git-linked).
2. In Vercel → Project → Settings → Environment Variables, add the variables from `.env.example`. Do not upload your local `.env`.
3. Create an Upstash Redis database and add its REST URL and token for durable indexing.
4. Redeploy after adding environment variables.
5. Run `npm run set-webhook` locally with the same environment values. It configures `https://YOUR-DOMAIN/api/bot/webhook`.
6. Add the bot as an admin to the source channel and post audio.
7. Add the bot to any group and use `/play song name`.

For group commands, Telegram normally delivers slash commands to bots in groups. If necessary, configure group privacy through BotFather.

## API
- `GET /api/health` — service/configuration status.
- `GET /api/tracks` — indexed tracks.
- `GET /api/tracks?q=burna&genre=Afrobeats` — search/filter.
- `GET /api/stream/:fileId` — server-side Telegram audio proxy; supports byte ranges.
- `POST /api/bot/webhook` — Telegram webhook receiver.

New uploads default to **Afrobeats** genre. Genre tagging can be extended using channel captions.

## Security and rights
- Keep the bot token only in server environment variables.
- Use a strong webhook secret and enable Redis persistence.
- Use a private source channel and upload only music you own or are licensed to distribute.
- Restrict CORS with `CORS_ORIGINS` if embedding the API elsewhere.
