/**
 * Runs inside the sealed frame's page. Finds text and controls that are cut off, overlapping, split or hard to read.
 * It can't use anything from outside itself, because only its text is sent to the browser.
 */
export function findProblems(): string[] {
  const found = new Map<string, string>(), SLACK = 3;
  const dot = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
  type Color = [number, number, number, number];
  const rgba = (color: string): Color => { dot.clearRect(0, 0, 1, 1); dot.fillStyle = color; dot.fillRect(0, 0, 1, 1); const [r, g, b, a] = dot.getImageData(0, 0, 1, 1).data; return [r!, g!, b!, a! / 255]; };
  const over = ([r, g, b, a]: Color, [x, y, z]: Color): Color => [r * a + x * (1 - a), g * a + y * (1 - a), b * a + z * (1 - a), 1];
  const light = ([r, g, b]: Color) => [r, g, b].map(c => c / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
  /** How readable text is on what's behind it. Null when that's a picture or gradient, which can't be worked out from styles. */
  const readable = (element: Element): number | null => {
    const layers: Color[] = []; let isSolid = false;
    for (let up: Element | null = element; up && !isSolid; up = up.parentElement ?? ((up.getRootNode() as ShadowRoot).host ?? null)) {
      const style = getComputedStyle(up);
      if (style.backgroundImage !== 'none' || style.position === 'absolute') return null;
      const color = rgba(style.backgroundColor); if (color[3] > 0) layers.push(color); isSolid = color[3] > 0.99;
    }
    if (!isSolid) layers.push(rgba(getComputedStyle(document.body).backgroundColor));
    const behind = layers.reverse().reduce((below, layer) => over(layer, below), [255, 255, 255, 1]);
    const [x, y] = [light(over(rgba(getComputedStyle(element).color), behind)), light(behind)].sort((p, q) => q - p) as [number, number];
    return (x + 0.05) / (y + 0.05);
  };
  for (const host of document.querySelectorAll('[data-part]')) {
    const outer = host.getBoundingClientRect(), texts: { rect: DOMRect; name: string; element: Element }[] = [];
    const walk = document.createTreeWalker(host.shadowRoot!, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let node: Node | null; (node = walk.nextNode());) {
      const words = node instanceof Text ? node : null, isText = !!words;
      const element = words ? words.parentElement : (node as Element);
      if (!element || ['STYLE', 'OPTION', 'TITLE', 'DESC'].includes(element.nodeName.toUpperCase())) continue;
      if (words ? !words.data.trim() : !['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(node.nodeName)) continue;
      if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      let rects: DOMRect[];
      if (isText) { const range = document.createRange(); range.selectNodeContents(node); rects = [...range.getClientRects()]; } else rects = [element.getBoundingClientRect()];
      rects = rects.filter(({ width, height }) => width > 2 && height > 2);
      const name = words ? words.data.trim().slice(0, 40) : `${node.nodeName.toLowerCase()} ${element.getAttribute('aria-label') ?? (element.getAttribute('name') || element.textContent!.trim())}`.trim().slice(0, 40);
      let hidden = false; const boxes = [{ box: outer, why: 'spills out of the part' }];
      for (let up: Element | null = isText ? element : element.parentElement; up; up = up.parentElement) {
        const style = getComputedStyle(up), box = up.getBoundingClientRect();
        if (box.width <= 2 || box.height <= 2 || (style.clipPath.startsWith('inset(50'))) hidden = true;
        if (style.overflowX !== 'visible' || style.overflowY !== 'visible') boxes.push({ box, why: 'is cut off' });
      }
      if (hidden) continue;
      if (words && rects.length && !element.closest('svg')) {
        // An ordinary word split over two lines. Addresses and very long words are allowed to.
        for (const match of words.data.matchAll(/(?<![\w/.:@-])[\p{L}’']{4,18}(?![\w/:@-])/gu)) {
          const word = document.createRange(); word.setStart(node, match.index); word.setEnd(node, match.index + match[0].length);
          const lines = [...word.getClientRects()].filter(({ width }) => width > 1);
          if (lines.length > 1 && lines.at(-1)!.top - lines[0]!.top > lines[0]!.height * 0.5 && getComputedStyle(element).writingMode === 'horizontal-tb') found.set(`the word "${match[0]}" is split across lines`, 'make the text smaller or its space wider');
        }
      }
      if (isText && rects.length && !element.closest('svg, :disabled')) {
        const style = getComputedStyle(element), size = parseFloat(style.fontSize), isLarge = size >= 24 || (size >= 18.6 && Number(style.fontWeight) >= 700), ratio = readable(element);
        if (ratio !== null && ratio < (isLarge ? 3 : 4.5) - 0.05) found.set(`"${name}" is hard to read against its background`, `${ratio.toFixed(1)} to 1`);
      }
      for (const rect of rects) for (const { box, why } of boxes) {
        const beyond = Math.max(box.left - rect.left, rect.right - box.right, box.top - rect.top, rect.bottom - box.bottom);
        // Tall letters hang out of a tight line box a little without looking cut.
        if (beyond > (isText ? Math.max(SLACK, rect.height * 0.22) : SLACK)) found.set(`"${name}" ${why}`, `${Math.round(beyond)}px`);
      }
      if (isText) texts.push(...rects.map(rect => ({ rect, name, element })));
    }
    texts.forEach((a, i) => texts.slice(i + 1).forEach(b => {
      if (a.element === b.element) return;
      const w = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left), h = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
      if (w > 5 && h > Math.min(a.rect.height, b.rect.height) * 0.4) found.set(`"${a.name}" overlaps "${b.name}"`, `${Math.round(h)}px`);
    }));
    if (document.documentElement.scrollWidth > innerWidth + SLACK) found.set('makes the page scroll sideways', `${document.documentElement.scrollWidth - innerWidth}px`);
  }
  return [...found].map(([what, by]) => `${what} (${by})`);
}
