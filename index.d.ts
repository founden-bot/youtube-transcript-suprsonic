export declare const VERSION: string;

export declare class YoutubeTranscriptError extends Error {
  constructor(message: string);
}

export declare class YoutubeTranscriptTooManyRequestError extends YoutubeTranscriptError {
  constructor();
}

export declare class YoutubeTranscriptVideoUnavailableError extends YoutubeTranscriptError {
  readonly videoId: string;
  constructor(videoId: string);
}

export declare class YoutubeTranscriptDisabledError extends YoutubeTranscriptError {
  readonly videoId: string;
  constructor(videoId: string);
}

export declare class YoutubeTranscriptNotAvailableError extends YoutubeTranscriptError {
  readonly videoId: string;
  constructor(videoId: string);
}

export declare class YoutubeTranscriptNotAvailableLanguageError extends YoutubeTranscriptError {
  readonly lang: string;
  readonly availableLangs: string[];
  readonly videoId: string;
  constructor(lang: string, availableLangs: string[], videoId: string);
}

export declare class SuprsonicError extends YoutubeTranscriptError {
  readonly status?: number;
  readonly retryAfter: number | null;
  /** On a 402: the checkout that buys credits for this account, no sign-in needed. */
  readonly paymentUrl: string | null;
  constructor(message: string, status?: number, retryAfter?: number | null, paymentUrl?: string | null);
}

export interface TranscriptConfig {
  /** Requested language code (e.g. "en", "es") or "original" for the spoken language. */
  lang?: string;
  /** Custom fetch implementation (defaults to globalThis.fetch). */
  fetch?: typeof globalThis.fetch;
  /** Optional AbortSignal. */
  signal?: AbortSignal;
  /** When true, return { videoDetails, segments } (youtube-transcript-plus compatibility). */
  videoDetails?: boolean;
  /** Optional Suprsonic API key override (defaults to process.env.SUPRSONIC_API_KEY). */
  apiKey?: string;
  /** Optional Suprsonic base URL override (defaults to https://suprsonic.ai). */
  baseUrl?: string;
}

export interface TranscriptResponse {
  text: string;
  duration: number;
  offset: number;
  lang: string;
}

export interface TranscriptResult {
  videoDetails: {
    title: string | null;
    uploader: string | null;
    duration: number | null;
    url: string;
    language: string;
    automatic: boolean;
  };
  segments: TranscriptResponse[];
}

export declare function fetchTranscript(
  videoId: string,
  config?: TranscriptConfig & { videoDetails?: false },
): Promise<TranscriptResponse[]>;
export declare function fetchTranscript(
  videoId: string,
  config: TranscriptConfig & { videoDetails: true },
): Promise<TranscriptResult>;

export declare class YoutubeTranscript {
  static fetchTranscript(
    videoId: string,
    config?: TranscriptConfig & { videoDetails?: false },
  ): Promise<TranscriptResponse[]>;
  static fetchTranscript(
    videoId: string,
    config: TranscriptConfig & { videoDetails: true },
  ): Promise<TranscriptResult>;
  static first(
    fn: ((videoId: string, config?: TranscriptConfig) => Promise<TranscriptResponse[] | TranscriptResult>) | null,
  ): void;
}

export default YoutubeTranscript;
