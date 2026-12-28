/** Splits an editing link into the parts a connection needs. */
export function readLink(link: string): { pageId: string; socketAddress: string } | null {
  if (!URL.canParse(link)) return null;
  const { protocol, host, pathname } = new URL(link);
  const pageId = /^\/p\/([A-Za-z0-9_-]{22})\/?$/.exec(pathname)?.[1];
  if (!pageId || (protocol !== 'https:' && protocol !== 'http:')) return null;
  return { pageId, socketAddress: `${protocol === 'https:' ? 'wss' : 'ws'}://${host}/api/pages/${pageId}/socket` };
}
