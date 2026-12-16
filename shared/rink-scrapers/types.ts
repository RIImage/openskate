/** One session as read from a rink's schedule, before it is classified. */
export type ScrapedSession = {
  /** Stable within one rink: the same session gets the same key on every run. */
  externalKey: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  priceText: string | null;
};

/** Only sessions that start inside this window are kept. */
export type ScrapeWindow = { from: Date; to: Date };
