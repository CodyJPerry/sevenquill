import { DurableObject } from 'cloudflare:workers';
// One room per page. The room puts every change in one agreed order and never deletes any.
export class PageRoom extends DurableObject {
  constructor(ctx: any, env: any) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS ops (seq INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT UNIQUE, who TEXT, body TEXT)');
  }
  fetch(req: Request) {
    const u = new URL(req.url), { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ who: u.searchParams.get('who') });
    for (const r of this.ctx.storage.sql.exec('SELECT * FROM ops WHERE seq > ? ORDER BY seq', +(u.searchParams.get('since') ?? 0))) server.send(this.pack(r));
    return new Response(null, { status: 101, webSocket: client });
  }
  pack(r: any) { return JSON.stringify({ ...JSON.parse(r.body), id: r.seq, ref: r.key, who: r.who }); }
  webSocketMessage(ws: WebSocket, raw: string) {
    const { key, op } = JSON.parse(raw), { who } = ws.deserializeAttachment();
    // A resend after a dropped connection carries the same key, so it is stored once.
    this.ctx.storage.sql.exec('INSERT OR IGNORE INTO ops (key, who, body) VALUES (?, ?, ?)', key, who, JSON.stringify(op));
    const msg = this.pack(this.ctx.storage.sql.exec('SELECT * FROM ops WHERE key = ?', key).one());
    for (const s of this.ctx.getWebSockets()) s.send(msg);
  }
  webSocketClose(ws: WebSocket) { ws.close(); }
}
export default { fetch: (req: Request, env: any) => req.headers.get('Upgrade') !== 'websocket' ? new Response('ok') : env.PAGE.getByName(new URL(req.url).pathname).fetch(req) };
