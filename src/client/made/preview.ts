import type { FontName } from '../../shared/blueprint/design';
import type { MadeApp } from '../../shared/blueprint/made-app';
import { fontFiles } from '../apps/app-fonts';

const base64 = (file: ArrayBuffer) => { let text = ''; for (const byte of new Uint8Array(file)) text += String.fromCharCode(byte); return btoa(text); };
/** Safe inside a script: nothing in it can close the tag. */
const asCode = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const asText = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** The page around the frame. It does the least a finished app needs: hand everything over, then follow its height. */
const AROUND = `const frame = document.createElement('iframe'), send = message => frame.contentWindow.postMessage(message, '*');
let height = 800;
const fit = () => {
  const room = document.documentElement.clientWidth, width = room <= 700 ? 390 : 1280, scale = Math.min(1, room / width);
  Object.assign(frame.style, { width: width + 'px', height: height + 'px', transform: 'scale(' + scale + ')', marginLeft: Math.max(0, (room - width) / 2) + 'px' });
  document.body.style.height = height * scale + 'px';
};
addEventListener('resize', fit);
addEventListener('message', ({ source, data }) => {
  if (source !== frame.contentWindow || !data) return;
  if (data.type === 'ready') {
    send({ type: 'open', blueprint: APP.blueprint, program: APP.program });
    send({ type: 'mix', mix: APP.mix });
    for (const { name, weight, file } of APP.fonts) send({ type: 'font', name, weight, file: Uint8Array.from(atob(file), letter => letter.charCodeAt(0)).buffer });
  }
  if (data.type === 'height') { height = data.height; fit(); }
  if (data.type === 'go') scrollTo({ top: data.top });
});
frame.title = document.title;
frame.setAttribute('sandbox', 'allow-scripts');
frame.srcdoc = FRAME;
document.body.append(frame);
fit();`;

/** The finished app as one file that opens without the internet, still in its sealed frame. */
export async function buildPreview({ name, blueprint, program, look, shell, parts }: MadeApp): Promise<string> {
  const answer = await fetch('/frame');
  if (!answer.ok) throw new Error('The frame didn’t load.');
  // On its own, the file has nothing sending its rules along with it, so they go inside. These three only work when sent.
  const rules = (answer.headers.get('Content-Security-Policy') ?? '').split(';').map(rule => rule.trim()).filter(rule => rule && !/^(frame-ancestors|sandbox|report)/.test(rule)).join('; ');
  const frame = (await answer.text()).replace('<meta charset="utf-8">', `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${rules}">`);
  const names = [...new Set<FontName>([look.display, look.text])];
  const fonts = (await Promise.all(names.map(async font => (await fontFiles(font)).map(({ weight, file }) => ({ name: font, weight, file: base64(file) }))))).flat();
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${asText(name)}</title>
<style>html, body { margin: 0; background: ${look.paper}; overflow-x: hidden; } iframe { display: block; border: 0; transform-origin: 0 0; }</style>
<body>
<script>
const APP = ${asCode({ blueprint, program, mix: { look, shell, parts }, fonts })};
const FRAME = ${asCode(frame)};
${AROUND}
</script>
</body>
</html>
`;
}
