# Eli x AI — Project Changelog

## 2026-12-24 — NaijaBeats initial build
- Created the NaijaBeats Node.js/Express application in `Botlizzy/music-bot`.
- Added a responsive Afrobeat-themed website with searchable music library, genre filters, and persistent bottom HTML5 audio player.
- Added Telegram Bot API webhook handling and indexing of new audio posts from the configured source channel.
- Added group commands: `/play`, `/stop`, `/skip`, `/list`, and `/help`. Group playback sends audio messages; it does not join voice chats.
- Added backend Telegram audio proxy at `/api/stream/:fileId`, keeping the bot token out of browser code.
- Added health and track-list API endpoints, CORS support, Vercel routing, environment template, webhook setup script, and README setup guide.
- Added optional Upstash Redis persistence guidance because Vercel functions are stateless.
- Documented Telegram Bot API's 20 MB hosted file-download limit and the inability to import historical channel messages through the standard Bot API.
- Improved group stop/skip behavior to remove the latest bot audio post where Telegram permissions allow.
- Production deployment tested: website returned HTTP 200; `/api/health` and `/api/tracks` returned HTTP 200.
- Remaining setup: add Telegram bot token, source channel ID, webhook secret, and Upstash Redis REST credentials in Vercel environment variables; then register the webhook and post music files to the source channel.
