/** One file for the archive: words, or bytes as they are. */
export type ZipFile = { path: string; content: string | Uint8Array };

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function checksum(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const numbers = (...pairs: (readonly [size: 2 | 4, value: number])[]) => {
  const bytes = new Uint8Array(pairs.reduce((sum, [size]) => sum + size, 0)), view = new DataView(bytes.buffer);
  let at = 0;
  for (const [size, value] of pairs) { if (size === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true); at += size; }
  return bytes;
};

/** Packs files without squeezing them. A few dozen lines here saves a package, and these files are small. */
export function zip(files: readonly ZipFile[]): Uint8Array<ArrayBuffer> {
  const VERSION = 20, UTF8_NAMES = 0x0800, NEW_YEAR_1980 = 0x21;
  const pieces: Uint8Array[] = [], index: Uint8Array[] = [];
  let offset = 0;
  for (const { path, content } of files) {
    const name = new TextEncoder().encode(path), bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
    const shared = [[2, VERSION], [2, UTF8_NAMES], [2, 0], [2, 0], [2, NEW_YEAR_1980], [4, checksum(bytes)], [4, bytes.length], [4, bytes.length], [2, name.length], [2, 0]] as const;
    const header = numbers([4, 0x04034b50], ...shared);
    index.push(numbers([4, 0x02014b50], [2, VERSION], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]), name);
    pieces.push(header, name, bytes);
    offset += header.length + name.length + bytes.length;
  }
  const indexLength = index.reduce((sum, { length }) => sum + length, 0);
  const all = [...pieces, ...index, numbers([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, indexLength], [4, offset], [2, 0])];
  const packed = new Uint8Array(all.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const piece of all) { packed.set(piece, at); at += piece.length; }
  return packed;
}
