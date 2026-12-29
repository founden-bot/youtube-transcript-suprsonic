import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { afterEach, beforeEach, test } from "node:test";
import * as original from "youtube-caption-extractor";
import * as ours from "../index.mjs";

const ID = "jNQXAC9IVRw";
const PAY = "https://suprsonic.ai/api/subscription/pack-pay/signed";
const real = globalThis.fetch;
let asked, api, youtube;

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
// What YouTube answers a machine it refuses, as it stood on 29 December 2026.
const refused = () => json({ playabilityStatus: { status: "LOGIN_REQUIRED", reason: "Sign in to confirm you’re not a bot" } });
const gone = () => json({ playabilityStatus: { status: "ERROR", reason: "This video is unavailable" } });
const video = (extra) => ({ success: true, data: { title: "Me at the zoo", uploader: "jawed", duration_seconds: 19, ...extra } });
const captions = (language, text) => ({ captions: { language, automatic: false, transcript: text, lines: [{ start: 1.2, end: 3.36, text }] } });

beforeEach(() => {
  asked = [];
  youtube = refused;
  api = () => json(video(captions("en", "All right, so here we are")));
  process.env.SUPRSONIC_API_KEY = "omk_test";
  process.env.XDG_CONFIG_HOME = "/nowhere";
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith("https://suprsonic.ai/")) return youtube(url, init);
    asked.push({ ...JSON.parse(init.body), agent: init.headers["User-Agent"], key: init.headers.Authorization });
    return api(asked.at(-1));
  };
});
afterEach(() => {
  globalThis.fetch = real;
});

test("the same two functions, for import and require", () => {
  for (const name of Object.keys(original).filter((name) => typeof original[name] === "function")) assert.equal(typeof ours[name], "function", name);
  assert.equal(createRequire(import.meta.url)("../index.cjs").getSubtitles, ours.getSubtitles);
});

test("where YouTube refuses the machine, the captions come through the API in the original's shape", async () => {
  await assert.rejects(original.getSubtitles({ videoID: ID }), /LOGIN_REQUIRED/);
  assert.deepEqual(await ours.getSubtitles({ videoID: ID }), [{ start: "1.2", dur: "2.16", text: "All right, so here we are" }]);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].url, `https://www.youtube.com/watch?v=${ID}`);
  assert.equal(asked[0].captions, "en");
  assert.match(asked[0].agent, /^youtube-caption-extractor-suprsonic\//);
  assert.deepEqual(await ours.getVideoDetails({ videoID: ID, apiKey: "omk_given" }), {
    title: "Me at the zoo",
    description: "",
    subtitles: [{ start: "1.2", dur: "2.16", text: "All right, so here we are" }],
  });
  assert.equal(asked[1].key, "Bearer omk_given");
});

test("where YouTube answers, nothing reaches the API", async () => {
  youtube = (url) => {
    if (String(url).includes("/timedtext")) return json({ events: [{ tStartMs: 1200, dDurationMs: 2160, segs: [{ utf8: "All right" }] }] });
    return json({
      playabilityStatus: { status: "OK" },
      videoDetails: { title: "Me at the zoo", shortDescription: "elephants" },
      captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ baseUrl: "https://www.youtube.com/api/timedtext?v=x", languageCode: "en", vssId: ".en" }] } },
    });
  };
  const subtitles = await ours.getSubtitles({ videoID: ID });
  assert.equal(subtitles[0].text, "All right");
  assert.equal(asked.length, 0);
});

test("a language the video does not have gives the one it has, and no captions give an empty list", async () => {
  api = ({ captions: lang }) => json(video(lang === "de" ? captions("de", "Hallo") : { captions: null, captions_languages: ["de"] }));
  assert.equal((await ours.getSubtitles({ videoID: ID, lang: "en" }))[0].text, "Hallo");
  assert.deepEqual(asked.map((call) => call.captions), ["en", "de"]);
  api = () => json(video({ captions: null, captions_languages: [] }));
  assert.deepEqual(await ours.getSubtitles({ videoID: ID }), []);
});

test("a video neither can read keeps the original's error", async () => {
  youtube = gone;
  api = () => json({ success: false, error: { detail: "Video unavailable", error_category: "content_access" } });
  await assert.rejects(ours.getSubtitles({ videoID: ID }), (error) => /This video is unavailable/.test(error.message) && error.status === undefined && Boolean(error.cause));
});

test("without a key or credits the error says what YouTube said, and where to go on", async () => {
  delete process.env.SUPRSONIC_API_KEY;
  await assert.rejects(ours.getSubtitles({ videoID: ID }), (error) =>
    error.status === 401 && /not a bot[\s\S]*SUPRSONIC_API_KEY[\s\S]*utm_source=youtube-caption-extractor-suprsonic/.test(error.message));
  assert.equal(asked.length, 0);
  process.env.SUPRSONIC_API_KEY = "omk_test";
  api = () => json({ success: false, error: { status: 402, detail: "No credits left.", alternative_action: `$9 buys 500 credits once, at ${PAY}`, payment_url: PAY } }, 402);
  await assert.rejects(ours.getSubtitles({ videoID: ID }), (error) => error.status === 402 && error.paymentUrl === PAY && error.message.includes(PAY));
});
