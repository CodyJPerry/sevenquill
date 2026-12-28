interface Env {
  /** Set only by the bulk sync test, which edits far faster than a person. */
  CHANGES_PER_MINUTE?: string;
  /** Set only by the expiry test, which can't wait 30 days. */
  PAGE_LIFETIME_MS?: string;
}
