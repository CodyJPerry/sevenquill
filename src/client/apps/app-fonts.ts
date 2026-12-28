import { fontFolder, type FontName } from '../../shared/blueprint/design';

/** Our own copies. The page loads them and hands them to the sealed frame, because the frame can't load anything. */
const FILES = import.meta.glob<string>([
  '/node_modules/@fontsource/{barlow,dm-mono,familjen-grotesk,figtree,ibm-plex-sans,jetbrains-mono,space-mono,karla,libre-franklin,nunito-sans,alegreya-sans}/files/*-latin-{400,500,700}-normal.woff2',
  '/node_modules/@fontsource/{bagel-fat-one,dela-gothic-one,gloock,league-gothic,libre-caslon-display,young-serif}/files/*-latin-400-normal.woff2',
  '/node_modules/@fontsource/{grenze,grenze-gotisch}/files/*-latin-600-normal.woff2',
], { query: '?url', import: 'default' });

export type FontFile = { weight: string; file: ArrayBuffer };
const loaded = new Map<FontName, Promise<FontFile[]>>();

async function load(name: FontName): Promise<FontFile[]> {
  const folder = `/@fontsource/${fontFolder(name)}/`;
  return Promise.all(Object.entries(FILES).filter(([path]) => path.includes(folder)).map(async ([path, address]) => {
    const answer = await fetch(await address());
    if (!answer.ok) throw new Error(`${name} didn’t load.`);
    return { weight: /-latin-(\d+)-/.exec(path)![1]!, file: await answer.arrayBuffer() };
  }));
}
const onPage = new Map<FontName, Promise<void>>();
/** Lets this page itself write in a designer's type. */
export function bringFontToPage(name: FontName): Promise<void> {
  const ready = onPage.get(name) ?? fontFiles(name).then(async files => {
    await Promise.allSettled(files.map(({ weight, file }) => { const face = new FontFace(name, file, { weight }); document.fonts.add(face); return face.load(); }));
  });
  onPage.set(name, ready);
  return ready;
}
export function fontFiles(name: FontName): Promise<FontFile[]> {
  const files = loaded.get(name) ?? load(name).catch(() => { loaded.delete(name); return []; });
  loaded.set(name, files);
  return files;
}
