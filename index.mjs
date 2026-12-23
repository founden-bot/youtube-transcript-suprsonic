import cjs from "./index.cjs";

export const {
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
} = cjs;

export default YoutubeTranscript;
