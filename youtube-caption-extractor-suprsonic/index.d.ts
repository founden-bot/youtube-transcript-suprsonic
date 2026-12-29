import type { Options as OriginalOptions, Subtitle, VideoDetails } from "youtube-caption-extractor";

export type { Subtitle, VideoDetails };

export interface Options extends OriginalOptions {
  /** Your Suprsonic API key (default: the SUPRSONIC_API_KEY variable, then the key `npx suprsonic-ai-sdk login` saved). */
  apiKey?: string;
}

/** When the API was needed and refused: `status` is 401 (no key) or 402 (no credits), and `paymentUrl` the checkout. */
export interface SuprsonicRefusal extends Error {
  status?: number;
  paymentUrl?: string | null;
}

export declare const VERSION: string;
export declare function getSubtitles(options: Options): Promise<Subtitle[]>;
/** Read through the API, `description` is an empty string: the API does not send it. */
export declare function getVideoDetails(options: Options): Promise<VideoDetails>;
