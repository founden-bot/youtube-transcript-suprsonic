"use strict";

const VERSION = "0.2.0";

const env = (name) => (typeof process !== "undefined" && process.env && process.env[name] ? process.env[name].trim() : "");
/** A module of Node's own, or null where there is none (Vercel Edge, Cloudflare Workers, a browser). Asked for when it is
 * needed: a `require("node:fs")` at the top keeps the whole package from loading there. */
const builtin = (name) => (typeof process !== "undefined" && process.getBuiltinModule ? process.getBuiltinModule(name) : null);

function savedKey() {
  const [fs, os, path] = ["node:fs", "node:os", "node:path"].map(builtin);
  if (!fs || !os || !path) return "";
  try {
    return fs.readFileSync(path.join(env("XDG_CONFIG_HOME") || path.join(os.homedir(), ".config"), "suprsonic", "key"), "utf8").trim();
  } catch {
    return "";
  }
}
const DEFAULT_BASE_URL = "https://suprsonic.ai";
const VIDEO_ID_RE = /(?:v=|\/shorts\/|\/embed\/|\/live\/|youtu\.be\/)([A-Za-z0-9_-]{11})/;
const BARE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const LANG_RE = /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/;

class YoutubeTranscriptError extends Error {
  constructor(message) {
    super(`[YoutubeTranscript] ${message}`);
    this.name = new.target.name;
  }
}

class YoutubeTranscriptTooManyRequestError extends YoutubeTranscriptError {
  constructor() {
    super("YouTube is receiving too many requests from this IP.");
  }
}

class YoutubeTranscriptVideoUnavailableError extends YoutubeTranscriptError {
  constructor(videoId) {
    super(`The video is no longer available (${videoId})`);
    this.videoId = videoId;
  }
}

class YoutubeTranscriptDisabledError extends YoutubeTranscriptError {
  constructor(videoId) {
    super(`Transcript is disabled on this video (${videoId})`);
    this.videoId = videoId;
  }
}

class YoutubeTranscriptNotAvailableError extends YoutubeTranscriptError {
  constructor(videoId) {
    super(`No transcripts are available for this video (${videoId})`);
    this.videoId = videoId;
  }
}

class YoutubeTranscriptNotAvailableLanguageError extends YoutubeTranscriptError {
  constructor(lang, availableLangs, videoId) {
    super(
      `No transcripts are available in ${lang} for this video (${videoId}). Available languages: ${availableLangs.join(", ")}`
    );
    this.lang = lang;
    this.availableLangs = availableLangs;
    this.videoId = videoId;
  }
}

class YoutubeTranscriptInvalidLangError extends YoutubeTranscriptError {
  constructor(lang) {
    super(`"${lang}" is not a language code. Use one such as "en" or "pt-BR".`);
    this.lang = lang;
  }
}

class YoutubeTranscriptInvalidVideoIdError extends YoutubeTranscriptError {
  constructor(message = "Provide a YouTube video ID or a YouTube/TikTok URL.") {
    super(message);
  }
}

class SuprsonicError extends YoutubeTranscriptError {
  constructor(message, status, retryAfter, paymentUrl) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter ?? null;
    this.paymentUrl = paymentUrl ?? null;
  }
}

function normalizeTarget(videoIdOrUrl) {
  const raw = String(videoIdOrUrl ?? "").trim();
  if (!raw) {
    throw new YoutubeTranscriptInvalidVideoIdError();
  }
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    const match = raw.match(VIDEO_ID_RE);
    return { url: raw, videoId: match ? match[1] : raw };
  }
  if (BARE_ID_RE.test(raw)) {
    return { url: `https://www.youtube.com/watch?v=${raw}`, videoId: raw };
  }
  if (raw.includes("youtube.com") || raw.includes("youtu.be") || raw.includes("tiktok.com")) {
    const url = `https://${raw.replace(/^\/+/, "")}`;
    const match = url.match(VIDEO_ID_RE);
    return { url, videoId: match ? match[1] : url };
  }
  throw new YoutubeTranscriptInvalidVideoIdError(`Invalid YouTube video ID or URL: ${raw}`);
}

function isNonBlockError(err) {
  if (!err || typeof err !== "object") return false;
  return (
    err.name === "YoutubeTranscriptDisabledError" ||
    err.name === "YoutubeTranscriptNotAvailableLanguageError" ||
    err.name === "YoutubeTranscriptVideoUnavailableError"
  );
}

let firstFetcher = null;

/** What the API knows of one video: title, uploader, duration, views, and its captions in the language asked for ("original":
 * the one it is spoken in). One credit, none when it has no captions in any language or the call fails. */
async function videoInfo(videoId, config = {}) {
  const { url, videoId: normalizedId } = normalizeTarget(videoId);
  const requestedLang = config.lang ? String(config.lang).trim() : "original";
  const key = `suprsonic:video:${url}:${requestedLang}`;
  const held = config.cache ? await config.cache.get(key) : null;
  if (held) return JSON.parse(held);
  const source = config.client ? config.client.split("/")[0] : "youtube-transcript-js";
  const apiKey =
    config.apiKey ||
    env("SUPRSONIC_API_KEY") ||
    savedKey();
  if (!apiKey) {
    throw new SuprsonicError(
      "Run `npx suprsonic-ai-sdk login` or `uvx suprsonic login` (saves ~/.config/suprsonic/key), set SUPRSONIC_API_KEY, or pass config.apiKey. " +
        `Get a free key with 25 credits (no card) at https://suprsonic.ai/get-api-key?utm_source=${source}&utm_medium=sdk`,
      401
    );
  }

  const baseUrl = (config.baseUrl || env("SUPRSONIC_BASE_URL") || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const fetchImpl = config.fetch || globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    throw new SuprsonicError("No fetch implementation available (requires Node 18+ or config.fetch).");
  }

  const request = {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": [config.client, `youtube-transcript-suprsonic/${VERSION}`].filter(Boolean).join(" "),
    },
    body: JSON.stringify({
      url,
      captions: requestedLang,
      caption_times: true,
    }),
    signal: config.signal,
  };
  let resp = await fetchImpl(`${baseUrl}/v1/video/info`, request);
  for (let again = 0; again < (config.retries || 0) && (resp.status === 429 || resp.status >= 500); again += 1) {
    await new Promise((resolve) => setTimeout(resolve, (config.retryDelay ?? 1000) * 2 ** again));
    resp = await fetchImpl(`${baseUrl}/v1/video/info`, request);
  }

  const rawText = await resp.text();
  let body = null;
  try {
    body = rawText ? JSON.parse(rawText) : null;
  } catch {
    body = null;
  }

  if (!resp.ok) {
    let detailMsg = rawText.slice(0, 400);
    let retryAfter = null;
    let paymentUrl = null;
    // The API answers a refusal as { error: {...} }. Until 0.1.3 only `detail` was read, so the message was the first 400
    // characters of raw JSON and lost the link that buys credits.
    const detail = body && typeof body === "object" ? body.error || body.detail : null;
    if (detail && typeof detail === "object") {
      detailMsg = [detail.detail || detail.title || "", detail.alternative_action || ""]
        .filter(Boolean)
        .join(" ")
        .trim() || detailMsg;
      if (typeof detail.retry_after_seconds === "number") retryAfter = detail.retry_after_seconds;
      if (typeof detail.payment_url === "string") paymentUrl = detail.payment_url;
    } else if (typeof detail === "string") {
      detailMsg = detail;
    }
    if (resp.status === 402 && !detailMsg.includes("suprsonic.ai")) {
      detailMsg = `${detailMsg} Add 500 credits for $9 or a $25 balance ($2 / 1,000 captions) at https://suprsonic.ai/get-api-key?buy_pack=starter_500&utm_source=${source}`.trim();
    }
    throw new SuprsonicError(`Suprsonic HTTP ${resp.status}: ${detailMsg}`, resp.status, retryAfter, paymentUrl);
  }

  if (!body || !body.success || !body.data) {
    const err = body && body.error ? body.error : {};
    const detail = err.detail || "Video info failed";
    const lower = String(detail).toLowerCase();
    if (
      lower.includes("private") ||
      lower.includes("unavailable") ||
      lower.includes("not found") ||
      err.error_category === "content_access"
    ) {
      throw new YoutubeTranscriptVideoUnavailableError(normalizedId);
    }
    throw new YoutubeTranscriptError(detail);
  }

  if (config.cache) await config.cache.set(key, JSON.stringify(body.data), config.cacheTTL);
  return body.data;
}

async function fetchTranscript(videoId, config = {}) {
  const { url, videoId: normalizedId } = normalizeTarget(videoId);
  if (config.lang && config.lang !== "original" && !LANG_RE.test(config.lang)) throw new YoutubeTranscriptInvalidLangError(config.lang);

  if (firstFetcher && !normalizedId.startsWith("http://") && !normalizedId.startsWith("https://")) {
    try {
      const local = await firstFetcher(normalizedId, config);
      if (Array.isArray(local) && local.length > 0) return local;
      if (local && typeof local === "object" && Array.isArray(local.segments) && local.segments.length > 0) {
        return local;
      }
    } catch (err) {
      if (isNonBlockError(err)) throw err;
    }
  }

  const data = await videoInfo(videoId, config);
  const captions = data.captions;
  if (!captions || typeof captions !== "object") {
    const available = Array.isArray(data.captions_languages) ? data.captions_languages : [];
    if (available.length === 0) {
      throw new YoutubeTranscriptDisabledError(normalizedId);
    }
    if (config.lang) {
      throw new YoutubeTranscriptNotAvailableLanguageError(config.lang, available, normalizedId);
    }
    throw new YoutubeTranscriptNotAvailableError(normalizedId);
  }

  const langCode = String(captions.language || config.lang || "original");
  const rawLines = Array.isArray(captions.lines) ? captions.lines : [];
  const segments = rawLines
    .filter((line) => line && line.text)
    .map((line) => {
      const start = Number(line.start || 0);
      const end = Number(line.end ?? start);
      return {
        text: String(line.text),
        offset: Number(start.toFixed(2)),
        duration: Number(Math.max(0, end - start).toFixed(2)),
        lang: langCode,
      };
    });

  if (segments.length === 0 && captions.transcript) {
    segments.push({
      text: String(captions.transcript),
      offset: 0,
      duration: 0,
      lang: langCode,
    });
  }

  if (config.videoDetails) {
    return {
      videoDetails: {
        videoId: normalizedId,
        title: data.title ?? null,
        author: data.uploader ?? null,
        channelId: data.channel_id ?? null,
        lengthSeconds: data.duration_seconds ?? null,
        viewCount: data.view_count ?? null,
        // The API does not send these two; they are here so that code reading them goes on.
        description: "",
        keywords: [],
        thumbnails: data.thumbnail_url ? [{ url: data.thumbnail_url }] : [],
        isLiveContent: Boolean(data.live_status) && data.live_status !== "not_live",
        uploader: data.uploader ?? null,
        duration: data.duration_seconds ?? null,
        url,
        language: langCode,
        automatic: Boolean(captions.automatic),
      },
      segments,
    };
  }

  return segments;
}

/** The languages a video has captions in. One credit: the API reads the video for it. */
async function listLanguages(videoId, config = {}) {
  const { videoId: normalizedId } = normalizeTarget(videoId);
  // "zxx" is the code for "no language": a video never has captions in it, and the answer names the ones it does have.
  const { captions_languages: codes } = await videoInfo(videoId, { ...config, lang: "zxx" });
  if (!Array.isArray(codes) || codes.length === 0) throw new YoutubeTranscriptDisabledError(normalizedId);
  const named = new Intl.DisplayNames(["en"], { type: "language", fallback: "code" });
  return codes.map((code) => {
    let languageName = code;
    try {
      languageName = named.of(code);
    } catch {
      // A code of YouTube's own, such as "en-xyz123": it is its own name.
    }
    return { languageCode: code, languageName, isAutoGenerated: null };
  });
}

const clock = (seconds, mark) => {
  const ms = Math.round(seconds * 1000);
  const two = (n) => String(Math.floor(n)).padStart(2, "0");
  return `${two(ms / 3_600_000)}:${two((ms / 60_000) % 60)}:${two((ms / 1000) % 60)}${mark}${String(ms % 1000).padStart(3, "0")}`;
};
const cues = (segments, mark) => segments.map(({ offset, duration }) => `${clock(offset, mark)} --> ${clock(offset + duration, mark)}`);

function toSRT(segments) {
  const times = cues(segments, ",");
  return segments.map(({ text }, at) => `${at + 1}\n${times[at]}\n${text}`).join("\n\n");
}

function toVTT(segments) {
  const times = cues(segments, ".");
  return `WEBVTT\n\n${segments.map(({ text }, at) => `${times[at]}\n${text}`).join("\n\n")}`;
}

const toPlainText = (segments, separator = "\n") => segments.map(({ text }) => text).join(separator);

const HOUR = 3_600_000;

/** Answers kept in memory, so that the same video asked for twice is one credit. */
class InMemoryCache {
  constructor(defaultTTL = HOUR) {
    this.defaultTTL = defaultTTL;
    this.held = new Map();
  }
  async get(key) {
    const entry = this.held.get(key);
    if (entry && entry.expires > Date.now()) return entry.value;
    this.held.delete(key);
    return null;
  }
  async set(key, value, ttl) {
    this.held.set(key, { value, expires: Date.now() + (ttl ?? this.defaultTTL) });
  }
}

/** The same in a folder, for programs that start again. */
class FsCache {
  constructor(cacheDir = "./cache", defaultTTL = HOUR) {
    this.cacheDir = cacheDir;
    this.defaultTTL = defaultTTL;
  }
  file(key) {
    return builtin("node:path").join(this.cacheDir, builtin("node:crypto").createHash("sha256").update(key).digest("hex"));
  }
  async get(key) {
    const { readFile, rm } = builtin("node:fs").promises;
    try {
      const entry = JSON.parse(await readFile(this.file(key), "utf8"));
      if (entry.expires > Date.now()) return entry.value;
      await rm(this.file(key), { force: true });
    } catch {
      // Not kept yet, or half written: asked for again.
    }
    return null;
  }
  async set(key, value, ttl) {
    const { mkdir, writeFile } = builtin("node:fs").promises;
    await mkdir(this.cacheDir, { recursive: true });
    await writeFile(this.file(key), JSON.stringify({ value, expires: Date.now() + (ttl ?? this.defaultTTL) }));
  }
}

class YoutubeTranscript {
  constructor(config = {}) {
    this.config = config;
  }
  fetchTranscript(videoId) {
    return fetchTranscript(videoId, this.config);
  }
  listLanguages(videoId) {
    return listLanguages(videoId, this.config);
  }

  static fetchTranscript(videoId, config) {
    return fetchTranscript(videoId, config);
  }
  static listLanguages(videoId, config) {
    return listLanguages(videoId, config);
  }

  /** Optional free-first hook: tries the given fetcher first and falls back to Suprsonic when YouTube blocks the IP. */
  static first(fn) {
    firstFetcher = typeof fn === "function" ? fn : null;
  }
}

module.exports = {
  VERSION,
  YoutubeTranscript,
  fetchTranscript,
  listLanguages,
  videoInfo,
  toSRT,
  toVTT,
  toPlainText,
  InMemoryCache,
  FsCache,
  YoutubeTranscriptError,
  YoutubeTranscriptTooManyRequestError,
  YoutubeTranscriptVideoUnavailableError,
  YoutubeTranscriptDisabledError,
  YoutubeTranscriptNotAvailableError,
  YoutubeTranscriptNotAvailableLanguageError,
  YoutubeTranscriptInvalidLangError,
  YoutubeTranscriptInvalidVideoIdError,
  SuprsonicError,
};
