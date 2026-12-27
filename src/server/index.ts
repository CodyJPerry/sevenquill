import { randomId } from './secrets';

export { PageRoom } from './page-room';

const PAGE_ID_BYTES = 16;
const SOCKET_PATH = /^\/api\/pages\/([A-Za-z0-9_-]{22})\/socket$/;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (pathname === '/api/pages' && request.method === 'POST') {
      const pageId = randomId(PAGE_ID_BYTES);
      await env.PAGE.getByName(pageId).create();
      return Response.json({ pageId }, { status: 201 });
    }

    const pageId = SOCKET_PATH.exec(pathname)?.[1];
    if (pageId) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket.', { status: 426 });
      return env.PAGE.getByName(pageId).fetch(request);
    }
    return new Response('Not found.', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
