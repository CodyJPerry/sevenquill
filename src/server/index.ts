import { AppRoom } from './app-room';
import { DesignRoom } from './design-room';
import { framePage } from './frame-page';
import { PageRoom } from './page-room';
import { PublicPage } from './public-page';
import { ALREADY_PLAYED, PERFORMERS, SCRIPT } from './script';
import { randomId } from './secrets';

export { AppRoom, DesignRoom, PageRoom, PublicPage };

const PAGE_ID_BYTES = 16;
const SOCKET_PATH = /^\/api\/pages\/([A-Za-z0-9_-]{22})\/socket$/;
const DESIGN_SOCKET_PATH = /^\/api\/designs\/([A-Za-z0-9_-]{22})\/socket$/;
const APP_SOCKET_PATH = /^\/api\/apps\/([A-Za-z0-9_-]{22})\/socket$/;
const LIVE_PATH = /^\/api\/live\/([A-Za-z0-9_-]{22})$/;
const HEADERS = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: HEADERS });

export default {
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url);

    if (pathname === '/frame') return framePage();

    if ((pathname === '/api/pages' || pathname === '/api/designs' || pathname === '/api/apps') && request.method === 'POST') {
      const visitor = request.headers.get('CF-Connecting-IP') ?? 'unknown';
      if (!((await env.NEW_PAGES?.limit({ key: visitor }))?.success ?? true)) return json({ reason: 'Too many new pages at once. Try again in a minute.' }, 429);
      const pageId = randomId(PAGE_ID_BYTES);
      // Whoever makes a page for a team gets its team key, once. This server never runs a designer and has no route that could.
      if (pathname === '/api/designs') return json({ pageId, teamKey: await env.DESIGN.getByName(pageId).create() }, 201);
      if (pathname === '/api/apps') return json({ pageId, teamKey: await env.APP.getByName(pageId).create() }, 201);
      await env.PAGE.getByName(pageId).create(searchParams.has('recorded'));
      return json({ pageId }, 201);
    }

    // The first screen's sample, so looking around doesn't create a page.
    if (pathname === '/api/sample') {
      const performers = Object.keys(PERFORMERS);
      return json({
        authors: Object.entries(PERFORMERS).map(([name, role], pigment) => ({ id: name, name, role, pigment })),
        changes: SCRIPT.slice(0, ALREADY_PLAYED + 1).map(({ by, draft }, i) => ({ ...draft, ref: `sample-${i}`, author: performers.find(name => name === by) })),
      });
    }

    const publicId = LIVE_PATH.exec(pathname)?.[1];
    if (publicId) {
      const content = await env.PUBLIC.getByName(publicId).read();
      return content ? json(content) : json({ reason: 'Nothing is published here.' }, 404);
    }

    const pageId = SOCKET_PATH.exec(pathname)?.[1];
    const designId = DESIGN_SOCKET_PATH.exec(pathname)?.[1];
    const appId = APP_SOCKET_PATH.exec(pathname)?.[1];
    if (pageId || designId || appId) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket.', { status: 426 });
      if (appId) return env.APP.getByName(appId).fetch(request);
      return designId ? env.DESIGN.getByName(designId).fetch(request) : env.PAGE.getByName(pageId!).fetch(request);
    }
    return new Response('Not found.', { status: 404, headers: HEADERS });
  },
} satisfies ExportedHandler<Env>;
