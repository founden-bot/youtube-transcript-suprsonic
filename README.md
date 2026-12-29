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

Everything `youtube-transcript-plus` 2.x exports is here too, under the same names: `fetchTranscript(videoId, { lang, videoDetails: true })`, `listLanguages`, `toSRT`, `toVTT`, `toPlainText`, `InMemoryCache`, `FsCache`, `new YoutubeTranscript({ lang })` and its errors.

```ts
import { fetchTranscript, InMemoryCache, toSRT } from "youtube-transcript-suprsonic";

const cache = new InMemoryCache(); // the same video asked for again is no second credit
const srt = toSRT(await fetchTranscript("jNQXAC9IVRw", { cache }));
```

Works with `import` and `require`, with TypeScript types, and with full YouTube or TikTok URLs. No dependencies, and nothing of Node is loaded up front, so it also runs on Vercel Edge and Cloudflare Workers.

Captions are read through [Suprsonic's video-info API](https://suprsonic.ai/apis/video-info?utm_source=youtube-transcript-js&utm_medium=readme) (**1 credit per video, 0 credits when a video has no captions**, or **$2 per 1,000 videos** from a prepaid balance). Try a YouTube or TikTok link in your browser without an account (with instant SRT, VTT, and TXT download) at [suprsonic.ai/youtube-transcript](https://suprsonic.ai/youtube-transcript?utm_source=youtube-transcript-js&utm_medium=readme) or [suprsonic.ai/tiktok-transcript](https://suprsonic.ai/tiktok-transcript?utm_source=youtube-transcript-js&utm_medium=readme).

## Install

```bash
npm install youtube-transcript-suprsonic
export SUPRSONIC_API_KEY=omk_...
```

A new key comes with 25 free credits (no card required): [get a key](https://suprsonic.ai/get-api-key?utm_source=youtube-transcript-js&utm_medium=readme). After that, 500 credits are $9 once (valid for 12 months), or a $25 prepaid balance bills $2 per 1,000 videos with captions.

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

## Try Live (Zero Login), Hosted Video MCP & Pricing

- **Zero-login browser playground:** [suprsonic.ai/playground](https://suprsonic.ai/playground?utm_source=youtube-transcript-suprsonic&utm_medium=npm)
- **Hosted Video MCP Server (Claude Code, Cursor, Codex, OpenAI Agents):** `https://suprsonic.ai/v1/mcp/video` (full 29-tool server: `https://suprsonic.ai/v1/mcp`)
- **9-Framework AI Agent Starter Cookbook:** [github.com/founden-bot/suprsonic-mcp-cookbook](https://github.com/founden-bot/suprsonic-mcp-cookbook)
- **Pricing ($0 on failed downloads):** 25 free credits on email confirmation (no card) at [suprsonic.ai/get-api-key](https://suprsonic.ai/get-api-key?utm_source=youtube-transcript-suprsonic&utm_medium=npm), prepaid packs (valid for 12 months) from [$9 Starter Pack (500 credits)](https://suprsonic.ai/get-api-key?buy_pack=starter_500&utm_source=youtube-transcript-suprsonic&utm_medium=npm), Pro $29/mo (7-day / 300-credit free trial) at [suprsonic.ai/plans](https://suprsonic.ai/plans), or [$290 Pro Annual Pass (24,000 credits)](https://suprsonic.ai/get-api-key?buy_pack=annual_pro_290&utm_source=youtube-transcript-suprsonic&utm_medium=npm).
