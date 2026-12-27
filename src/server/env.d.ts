interface Env {
  /** Set only by the bulk sync test, which edits far faster than a person. */
  CHANGES_PER_MINUTE?: string;
}
