"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const VERSION = "0.1.3";

function savedKey() {
  try {
    const root = (typeof process !== "undefined" && process.env && process.env.XDG_CONFIG_HOME
      ? process.env.XDG_CONFIG_HOME.trim()
      : "") || path.join(os.homedir(), ".config");
    return fs.readFileSync(path.join(root, "suprsonic", "key"), "utf8").trim();
  } catch {
    return "";
  }
}
const DEFAULT_BASE_URL = "https://suprsonic.ai";
const VIDEO_ID_RE = /(?:v=|\/shorts\/|\/embed\/|\/live\/|youtu\.be\/)([A-Za-z0-9_-]{11})/;
const BARE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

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
    throw new YoutubeTranscriptError("Provide a YouTube video ID or a YouTube/TikTok URL.");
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
  throw new YoutubeTranscriptError(`Invalid YouTube video ID or URL: ${raw}`);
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

async function fetchTranscript(videoId, config = {}) {
  const { url, videoId: normalizedId } = normalizeTarget(videoId);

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

  const apiKey =
    config.apiKey ||
    (typeof process !== "undefined" && process.env && process.env.SUPRSONIC_API_KEY
      ? process.env.SUPRSONIC_API_KEY.trim()
      : "") ||
    savedKey();
  if (!apiKey) {
    throw new SuprsonicError(
      "Run `npx suprsonic-ai-sdk login` or `uvx suprsonic login` (saves ~/.config/suprsonic/key), set SUPRSONIC_API_KEY, or pass config.apiKey. Get a free key with 25 credits (no card) at https://suprsonic.ai/get-api-key?utm_source=youtube-transcript-js&utm_medium=sdk",
      401
    );
  }

  const baseUrl = (
    config.baseUrl ||
    (typeof process !== "undefined" && process.env && process.env.SUPRSONIC_BASE_URL) ||
    DEFAULT_BASE_URL
  ).replace(/\/+$/, "");
  const fetchImpl = config.fetch || globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    throw new SuprsonicError("No fetch implementation available (requires Node 18+ or config.fetch).");
  }

  const requestedLang = config.lang ? String(config.lang).trim() : "original";
  const resp = await fetchImpl(`${baseUrl}/v1/video/info`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": `youtube-transcript-suprsonic/${VERSION}`,
    },
    body: JSON.stringify({
      url,
      captions: requestedLang,
      caption_times: true,
    }),
    signal: config.signal,
  });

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
      detailMsg = `${detailMsg} Add 500 credits for $9 or a $25 balance ($2 / 1,000 captions) at https://suprsonic.ai/get-api-key?buy_pack=starter_500&utm_source=youtube-transcript-js`.trim();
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

  const data = body.data;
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
        title: data.title ?? null,
        uploader: data.uploader ?? null,
        duration: data.duration ?? null,
        url,
        language: langCode,
        automatic: Boolean(captions.automatic),
      },
      segments,
    };
  }

  return segments;
}

class YoutubeTranscript {
  static fetchTranscript(videoId, config) {
    return fetchTranscript(videoId, config);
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
  YoutubeTranscriptError,
  YoutubeTranscriptTooManyRequestError,
  YoutubeTranscriptVideoUnavailableError,
  YoutubeTranscriptDisabledError,
  YoutubeTranscriptNotAvailableError,
  YoutubeTranscriptNotAvailableLanguageError,
  SuprsonicError,
};
