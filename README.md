# youtube-transcript-suprsonic

Drop-in replacement for [youtube-transcript](https://www.npmjs.com/package/youtube-transcript) and [youtube-transcript-plus](https://www.npmjs.com/package/youtube-transcript-plus) that works on Vercel, AWS Lambda, Next.js, Docker, Cloudflare Workers, and GitHub Actions without proxies or cookies.

Code that works locally fails on cloud servers with empty transcripts, `YoutubeTranscriptDisabledError` (even when the video has captions), or `YoutubeTranscriptTooManyRequestError`.

Swap one import line and keep the rest of your code:

```diff
- import { YoutubeTranscript } from "youtube-transcript";
+ import { YoutubeTranscript } from "youtube-transcript-suprsonic";
```

```ts
import { YoutubeTranscript } from "youtube-transcript-suprsonic";

const lines = await YoutubeTranscript.fetchTranscript("jNQXAC9IVRw", { lang: "en" });
// [{ text: "All right, so here we are", offset: 1.2, duration: 2.5, lang: "en" }, ...]
```

Also supports `youtube-transcript-plus`'s top-level `fetchTranscript(videoId, { lang, videoDetails: true })`, CommonJS (`require`), TypeScript types, and full YouTube or TikTok URLs. Zero dependencies, Node 18+ / Edge `fetch`.

Captions are read through [Suprsonic's video-info API](https://suprsonic.ai/apis/video-info?utm_source=youtube-transcript-js&utm_medium=readme) (**1 credit per video, 0 credits when a video has no captions**, or **$2 per 1,000 videos** from a non-expiring prepaid balance). Try a YouTube or TikTok link in your browser without an account (with instant SRT, VTT, and TXT download) at [suprsonic.ai/youtube-transcript](https://suprsonic.ai/youtube-transcript?utm_source=youtube-transcript-js&utm_medium=readme) or [suprsonic.ai/tiktok-transcript](https://suprsonic.ai/tiktok-transcript?utm_source=youtube-transcript-js&utm_medium=readme).

## Install

```bash
npm install youtube-transcript-suprsonic
export SUPRSONIC_API_KEY=omk_...
```

A new key comes with 25 free credits (no card required): [get a key](https://suprsonic.ai/get-api-key?utm_source=youtube-transcript-js&utm_medium=readme). After that, 500 credits are $9 once (never expire), or a $25 prepaid balance bills $2 per 1,000 videos with captions.

## Why cloud servers fail (measured)

On 23 December 2026 we tested six free YouTube transcript packages (including `youtube-transcript`, `youtube-transcript-plus`, and `youtubei.js`) across eight GitHub Actions cloud machines on eight public videos (64 video attempts each). The best free tool got 6 of 64 (and the Node packages often returned misleading "disabled" errors when YouTube blocked the IP); Suprsonic returned all 64. Full public test: [founden-bot/youtube-transcripts-measured](https://github.com/founden-bot/youtube-transcripts-measured) and [why YouTube transcripts work locally but not on a server](https://suprsonic.ai/articles/youtube-transcript-works-locally-not-on-server?utm_source=youtube-transcript-js&utm_medium=readme).

## Free first, Suprsonic only when blocked

```ts
import { YoutubeTranscript as FreeYoutubeTranscript } from "youtube-transcript";
import { YoutubeTranscript } from "youtube-transcript-suprsonic";

YoutubeTranscript.first((id, cfg) => FreeYoutubeTranscript.fetchTranscript(id, cfg));

const lines = await YoutubeTranscript.fetchTranscript("jNQXAC9IVRw");
```

## TikTok URLs and whole channels

```ts
import { fetchTranscript } from "youtube-transcript-suprsonic";

const lines = await fetchTranscript("https://www.tiktok.com/@nasa/video/7722259756647288077");
```

For a whole YouTube channel, playlist, or TikTok account as one file, use [suprsonic.ai/youtube-channel-transcripts](https://suprsonic.ai/youtube-channel-transcripts?utm_source=youtube-transcript-js&utm_medium=readme) or [suprsonic.ai/tiktok-profile-transcripts](https://suprsonic.ai/tiktok-profile-transcripts?utm_source=youtube-transcript-js&utm_medium=readme).

## License

MIT. Made by [Suprsonic](https://suprsonic.ai/?utm_source=youtube-transcript-js&utm_medium=readme). Not affiliated with YouTube, TikTok, or the maintainers of `youtube-transcript`.

## Live Browser Tools, 17 Agent Skills & Workflow Templates (Suprsonic)

Test every capability interactively in the browser or drop straight into Claude Code, Cursor, n8n, Make.com, or keyless x402 / Stripe MPP:

- **All 28 Unified APIs & Free API Key (25 credits, no card):** [suprsonic.ai/apis](https://suprsonic.ai/apis) · [suprsonic.ai/get-api-key](https://suprsonic.ai/get-api-key)
- **Live Browser Tools (CSV/JSON export, $0 on failures):** [Deep Research](https://suprsonic.ai/deep-research) · [Structured JSON Extractor](https://suprsonic.ai/json-extractor) · [File Converter (17 formats)](https://suprsonic.ai/file-converter) · [People Enrichment](https://suprsonic.ai/people-enrichment) · [Company Enrichment](https://suprsonic.ai/company-enrichment) · [Google Maps Scraper](https://suprsonic.ai/google-maps-scraper) · [Invoice OCR](https://suprsonic.ai/invoice-parser) · [Background Remover](https://suprsonic.ai/background-remover) · [Text to Speech](https://suprsonic.ai/text-to-speech) · [AI Image Generator](https://suprsonic.ai/ai-image-generator) · [Sound Effects](https://suprsonic.ai/sound-effects-generator) · [Domain Checker](https://suprsonic.ai/domain-checker)
- **17 Ready-to-Use Agent Skills (Claude Code / Cursor / Codex):** [github.com/founden-bot/suprsonic-skills](https://github.com/founden-bot/suprsonic-skills)
- **12 Importable n8n Workflow Templates & Verified Node (`n8n-nodes-suprsonic`):** [github.com/founden-bot/n8n-suprsonic-workflows](https://github.com/founden-bot/n8n-suprsonic-workflows) · [suprsonic.ai/integrations/n8n](https://suprsonic.ai/integrations/n8n)
- **20+ Interactive Hugging Face Spaces:** [huggingface.co/suprsonic](https://huggingface.co/suprsonic)
