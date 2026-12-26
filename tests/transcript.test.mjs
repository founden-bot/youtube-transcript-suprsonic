import assert from "node:assert/strict";
import { test } from "node:test";
import YoutubeTranscript, {
  VERSION,
  fetchTranscript,
  YoutubeTranscriptDisabledError,
  YoutubeTranscriptNotAvailableLanguageError,
  YoutubeTranscriptVideoUnavailableError,
  SuprsonicError,
} from "../index.mjs";

const OK_PAYLOAD = {
  success: true,
  data: {
    title: "Me at the zoo",
    uploader: "jawed",
    duration: 19,
    captions_languages: ["en", "es"],
    captions: {
      language: "en",
      automatic: false,
      transcript: "All right, so here we are in front of the elephants.",
      lines: [
        { start: 1.2, end: 3.7, text: "All right, so here we are" },
        { start: 3.7, end: 6.1, text: "in front of the elephants." },
      ],
    },
  },
  credits_used: 1,
};

test("YoutubeTranscript.fetchTranscript matches youtube-transcript 1.3.1 response shape", async () => {
  const seen = [];
  const mockFetch = async (url, init) => {
    seen.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return new Response(JSON.stringify(OK_PAYLOAD), { status: 200 });
  };

  const rows = await YoutubeTranscript.fetchTranscript("jNQXAC9IVRw", {
    lang: "en",
    apiKey: "omk_test",
    fetch: mockFetch,
  });

  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { text: "All right, so here we are", offset: 1.2, duration: 2.5, lang: "en" });
  assert.deepEqual(rows[1], { text: "in front of the elephants.", offset: 3.7, duration: 2.4, lang: "en" });
  assert.equal(seen[0].url, "https://suprsonic.ai/v1/video/info");
  assert.equal(seen[0].headers["User-Agent"], `youtube-transcript-suprsonic/${VERSION}`);
  assert.deepEqual(seen[0].body, {
    url: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    captions: "en",
    caption_times: true,
  });
});

test("fetchTranscript supports TikTok URLs and videoDetails (youtube-transcript-plus)", async () => {
  const tiktokUrl = "https://www.tiktok.com/@nasa/video/7722259756647288077";
  const mockFetch = async (_url, init) => {
    assert.equal(JSON.parse(init.body).url, tiktokUrl);
    return new Response(JSON.stringify(OK_PAYLOAD), { status: 200 });
  };

  const res = await fetchTranscript(tiktokUrl, {
    apiKey: "omk_test",
    videoDetails: true,
    fetch: mockFetch,
  });
  assert.equal(res.videoDetails.title, "Me at the zoo");
  assert.equal(res.segments.length, 2);
});

test("maps disabled captions, missing language, unavailable videos, and 402 billing errors", async () => {
  await assert.rejects(
    YoutubeTranscript.fetchTranscript("jNQXAC9IVRw", {
      apiKey: "omk_test",
      fetch: async () => new Response(JSON.stringify({ success: true, data: { captions: null, captions_languages: [] } }), { status: 200 }),
    }),
    YoutubeTranscriptDisabledError,
  );

  await assert.rejects(
    YoutubeTranscript.fetchTranscript("jNQXAC9IVRw", {
      lang: "fr",
      apiKey: "omk_test",
      fetch: async () => new Response(JSON.stringify({ success: true, data: { captions: null, captions_languages: ["en", "es"] } }), { status: 200 }),
    }),
    (err) => err instanceof YoutubeTranscriptNotAvailableLanguageError && err.availableLangs.includes("en"),
  );

  await assert.rejects(
    YoutubeTranscript.fetchTranscript("jNQXAC9IVRw", {
      apiKey: "omk_test",
      fetch: async () =>
        new Response(JSON.stringify({ success: false, error: { detail: "Video unavailable", error_category: "content_access" } }), { status: 200 }),
    }),
    YoutubeTranscriptVideoUnavailableError,
  );

  // The answer as the API gives it: the refusal is under `error`, and its links stand past the first 400 characters.
  const pay = "https://suprsonic.ai/api/subscription/pack-pay/signed";
  const refusal = {
    success: false,
    data: null,
    error: {
      type: "https://api.o-mega.ai/errors/insufficient-credits",
      title: "Insufficient Suprsonic API credits",
      status: 402,
      detail: "This call needs 1 credit, and your Suprsonic account has no credits left.",
      alternative_action: `Keep going now: $9 buys 500 credits once, with no subscription, at ${pay}`,
      payment_url: pay,
    },
    metadata: { filler: "x".repeat(400) },
  };
  await assert.rejects(
    YoutubeTranscript.fetchTranscript("jNQXAC9IVRw", {
      apiKey: "omk_test",
      fetch: async () => new Response(JSON.stringify(refusal), { status: 402 }),
    }),
    (err) => err instanceof SuprsonicError && err.status === 402 && err.paymentUrl === pay
      && err.message.endsWith(`Suprsonic HTTP 402: ${refusal.error.detail} ${refusal.error.alternative_action}`),
  );
  // An answer with no refusal in it (a gateway's page) still says where credits are bought.
  await assert.rejects(
    YoutubeTranscript.fetchTranscript("jNQXAC9IVRw", {
      apiKey: "omk_test",
      fetch: async () => new Response("Payment Required", { status: 402 }),
    }),
    (err) => err.status === 402 && err.paymentUrl === null && err.message.includes("https://suprsonic.ai/get-api-key?buy_pack=starter_500"),
  );
});

test("free-first fallback tries local fetcher and falls back to Suprsonic on block", async () => {
  YoutubeTranscript.first(async () => {
    throw new Error("YouTube blocked this cloud IP");
  });
  try {
    const rows = await YoutubeTranscript.fetchTranscript("jNQXAC9IVRw", {
      apiKey: "omk_test",
      fetch: async () => new Response(JSON.stringify(OK_PAYLOAD), { status: 200 }),
    });
    assert.equal(rows.length, 2);
  } finally {
    YoutubeTranscript.first(null);
  }
});
