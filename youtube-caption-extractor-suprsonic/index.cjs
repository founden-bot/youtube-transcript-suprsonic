"use strict";

const original = require("youtube-caption-extractor");
const { videoInfo } = require("youtube-transcript-suprsonic");

const VERSION = "0.1.0";
const CLIENT = `youtube-caption-extractor-suprsonic/${VERSION}`;
/** Answers that are about the caller's key, not about the video: no key or a wrong one, no credits, not allowed. */
const ABOUT_THE_KEY = [401, 402, 403];

/** The captions through the API. Like the original, a language the video does not have gives the captions it does have. */
async function throughApi({ videoID, lang = "en", apiKey }) {
  const config = { lang, apiKey, client: CLIENT };
  let video = await videoInfo(videoID, config);
  if (!video.captions && video.captions_languages && video.captions_languages.length) {
    video = await videoInfo(videoID, { ...config, lang: video.captions_languages[0] });
  }
  const lines = (video.captions && video.captions.lines) || [];
  return {
    title: video.title || "",
    description: "", // the API does not send it
    subtitles: lines.map(({ start, end, text }) => ({ start: String(start), dur: String(Number((end - start).toFixed(3))), text })),
  };
}

/** The original's own answer, and the API's only where YouTube refuses the machine. */
async function read(ask, options, pick) {
  let refused;
  try {
    return await ask(options);
  } catch (error) {
    refused = error;
  }
  try {
    return pick(await throughApi(options));
  } catch (error) {
    // A video neither can read keeps the original's error, which says what YouTube said. Nothing was charged for it.
    if (!ABOUT_THE_KEY.includes(error.status)) throw Object.assign(refused, { cause: error });
    const said = error.message.replace(/^\[YoutubeTranscript\] /, "");
    throw Object.assign(new Error(`${refused.message}\nSuprsonic can read it from elsewhere. ${said}`, { cause: refused }), {
      status: error.status,
      paymentUrl: error.paymentUrl,
    });
  }
}

const getSubtitles = (options) => read(original.getSubtitles, options, ({ subtitles }) => subtitles);
const getVideoDetails = (options) => read(original.getVideoDetails, options, (details) => details);

module.exports = { VERSION, getSubtitles, getVideoDetails };
