# youtube-caption-extractor-suprsonic

[youtube-caption-extractor](https://www.npmjs.com/package/youtube-caption-extractor) that keeps working once your code runs
on Vercel, AWS Lambda, Cloudflare Workers, Docker or a rented server.

The same two functions, the same answers. It asks YouTube with the original package first, which is free. Where YouTube
refuses the machine (`LOGIN_REQUIRED - Sign in to confirm you're not a bot`), the captions come through
[Suprsonic's API](https://suprsonic.ai/apis/video-info?utm_source=youtube-caption-extractor-suprsonic&utm_medium=readme)
instead, for 1 credit.

```diff
- import { getSubtitles } from "youtube-caption-extractor";
+ import { getSubtitles } from "youtube-caption-extractor-suprsonic";
```

```sh
npm install youtube-caption-extractor-suprsonic
export SUPRSONIC_API_KEY=omk_...   # 25 free credits, no card
```

[Get a free key](https://suprsonic.ai/get-api-key?utm_source=youtube-caption-extractor-suprsonic&utm_medium=readme). On your
own computer you may never need it: YouTube answers most home connections.

```ts
import { getSubtitles, getVideoDetails } from "youtube-caption-extractor-suprsonic";

const subtitles = await getSubtitles({ videoID: "jNQXAC9IVRw", lang: "en" });
// [{ start: "1.2", dur: "2.16", text: "All right, so here we are, in front of the elephants" }, ...]

const { title } = await getVideoDetails({ videoID: "jNQXAC9IVRw" });
```

## Next.js on Vercel

```ts
// app/api/captions/route.ts
import { getSubtitles } from "youtube-caption-extractor-suprsonic";

export async function GET(request: Request) {
  const videoID = new URL(request.url).searchParams.get("v") ?? "";
  return Response.json(await getSubtitles({ videoID, lang: "en" }));
}
```

Add `SUPRSONIC_API_KEY` under Settings > Environment Variables.

## How often servers are refused

On 29 December 2026 eight cloud machines (GitHub Actions) each asked for the captions of eight public videos.
`youtube-caption-extractor` 1.10.3 got them 8 of 64 times, and all eight were the same video. The other 56 ended in
`LOGIN_REQUIRED - Sign in to confirm you're not a bot`. youtube-transcript-api, yt-dlp, youtube-transcript and
youtube-transcript-plus also got 8 of 64. Suprsonic's API, asked for the same eight in the same run, gave all eight, each in
14 to 23 seconds. The test and its logs are public:
[youtube-transcripts-measured](https://github.com/founden-bot/youtube-transcripts-measured).

## If you use youtube-captions-scraper

[youtube-captions-scraper](https://www.npmjs.com/package/youtube-captions-scraper) has the same call. Its last version, 2.0.3 of
February 2024, now answers with an empty list, on a home computer too: on 29 December 2026 it gave nothing for four videos that
have captions, and this package read all four. Change the name and leave the rest:

```diff
- const { getSubtitles } = require("youtube-captions-scraper");
+ const { getSubtitles } = require("youtube-caption-extractor-suprsonic");
```

## What it costs

- An answer YouTube gives: nothing.
- An answer through the API: 1 credit. A video without captions, or one that cannot be read: 0.
- A video that has captions, only not in your language: like the original, you get the ones it has. That is a second read, so
  2 credits.
- 25 credits come with a new key. 500 credits are $9 once, valid for 12 months; [Pro](https://suprsonic.ai/plans?utm_source=youtube-caption-extractor-suprsonic&utm_medium=readme)
  is $29 a month for 2,000, and a $25 prepaid balance reads 1,000 videos for $2.

## When something is refused

```ts
try {
  await getSubtitles({ videoID });
} catch (error) {
  error.status;     // 401: no API key. 402: no credits left. Anything else is the original's own error.
  error.paymentUrl; // with a 402: a checkout for this account that needs no sign-in
}
```

Read through the API, `getVideoDetails` gives an empty `description`: the API does not send it.

For whole channels and playlists, TikTok links, SRT and VTT files, see
[youtube-transcript-suprsonic](https://www.npmjs.com/package/youtube-transcript-suprsonic), which this package uses.

MIT. Made by [Suprsonic](https://suprsonic.ai/?utm_source=youtube-caption-extractor-suprsonic&utm_medium=readme). Not
affiliated with YouTube or the makers of youtube-caption-extractor.
