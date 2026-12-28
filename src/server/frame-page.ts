import script from 'virtual:frame-script';

/** Anything loose, laid out before the drawing starts. Designers choose columns and places, never heights, so nothing gets squeezed. */
const STYLES = `html,body{margin:0}body{background:var(--paper);color:var(--ink);font:16px/1.45 var(--text)}
.shell{box-sizing:border-box}.shell>*{container-type:inline-size;border-radius:var(--radius)}
.shell>[data-checking]{outline:4px solid var(--second);outline-offset:3px}.shell>[data-fixing]{outline:4px dashed var(--main);outline-offset:3px}`;
const SHELL_RULES = `.shell{height:auto!important;max-height:none!important;min-height:0!important;overflow:visible!important;align-content:start!important;grid-template-rows:none!important;grid-auto-rows:minmax(min-content,auto)!important}
.shell>*{height:auto!important;min-height:0!important;max-height:none!important;min-width:0!important;overflow:visible!important;background-color:var(--paper)!important}
@media(max-width:700px){.shell{display:grid!important;grid-template-areas:none!important;grid-template-columns:minmax(0,1fr)!important}.shell>*{grid-area:auto!important}}`;

const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>A designed app</title><style>${STYLES}</style><style id="arrangement"></style><style>${SHELL_RULES}</style><body><main class="shell"></main><script>${script.replace(/<(?=\/script|!--)/gi, '\\x3c')}</script></body></html>`;

const scriptOf = (page: string) => page.slice(page.indexOf('<script>') + '<script>'.length, page.lastIndexOf('</script>'));

async function headers(): Promise<HeadersInit> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(scriptOf(PAGE)));
  const hash = btoa(String.fromCharCode(...new Uint8Array(digest)));
  return {
    'Content-Type': 'text/html; charset=utf-8',
    // Only our own script may run in the page. An AI's program runs in a worker made from a blob, which takes on these same rules.
    // No address is allowed anywhere, and "sandbox" keeps it sealed even when someone opens /frame directly.
    'Content-Security-Policy': `default-src 'none'; script-src 'sha256-${hash}'; worker-src blob:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox allow-scripts`,
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), display-capture=(), clipboard-read=(), clipboard-write=()',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
    'Cache-Control': 'no-cache',
  };
}

export const framePage = async () => new Response(PAGE, { headers: await headers() });
