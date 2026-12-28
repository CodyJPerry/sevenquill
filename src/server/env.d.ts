/** The sealed frame's script as text. vite.config.ts makes it from src/frame. */
declare module 'virtual:frame-script' { const script: string; export default script }

interface Env {
  /** Set only by the bulk sync test, which edits far faster than a person. */
  CHANGES_PER_MINUTE?: string;
  /** Set only by the expiry test, which can't wait 30 days. */
  PAGE_LIFETIME_MS?: string;
}
