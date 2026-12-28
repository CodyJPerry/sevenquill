/**
 * Checks for CSS that a designer wrote. The sealed frame already blocks every outside file.
 * These rules refuse them earlier, with a reason, and keep each part able to wear anyone's colors and type.
 */
const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|:[^;{}]*\b(?:white|black)\b/i;
const AT_RULES = new Set(['@container', '@media', '@supports', '@keyframes']);
/** Takes out comments and the insides of strings, in one pass, so neither can hide the other. */
const bare = (css: string) => css.replace(/\/\*[\s\S]*?\*\/|"(?:[^"\\\n]|\\[\s\S])*"|'(?:[^'\\\n]|\\[\s\S])*'/g, found => (found.startsWith('/*') ? ' ' : '""'));
/** A drawing inside the same part, such as url(#fade). */
const withoutLocalLinks = (css: string) => css.replace(/url\(\s*(["']?)#[\w-]+\1\s*\)/gi, 'none');
/** A mask only uses how solid a color is, so a fixed one there is harmless. */
const withoutMasks = (css: string) => css.replace(/(?:-webkit-)?mask(?:-image)?\s*:[^;{}]*/gi, '');

export function styleProblems(css: string): string[] {
  const plain = bare(withoutLocalLinks(css));
  const reasons: string[] = [];
  if (/[\\<]|\/\*/.test(plain) || /["']/.test(plain.replaceAll('""', ''))) reasons.push('styles with an escape, an open string or an open comment');
  if (/(?:url|src|image|image-set|element|expression)\s*\(/i.test(plain)) reasons.push('styles that load a file');
  for (const [rule] of plain.matchAll(/@[\w-]+/g)) if (!AT_RULES.has(rule.toLowerCase())) reasons.push(`the style rule ${rule}`);
  if (/position\s*:\s*(?:fixed|sticky)/i.test(plain)) reasons.push('a fixed or sticky position');
  if (COLOR.test(withoutMasks(plain))) reasons.push('a fixed color');
  if (/font(?:-family)?\s*:[^;{}]*""/i.test(plain)) reasons.push('a font name');
  return reasons;
}

const SHELL_SELECTOR = /^\.shell(?:\s*>\s*(?:\*|\[data-part(?:=([a-z0-9]+))?\]))?$/;

/** A shell only places parts. It can't reach inside them. */
export function shellProblems(css: string, partIds: readonly string[]): string[] {
  const plain = css.replace(/\[data-part=(["'])([a-z0-9]+)\1\]/g, '[data-part=$2]');
  const reasons = styleProblems(plain);
  for (const [, selectors] of bare(plain).matchAll(/(?:^|[{}])\s*([^{}@]+)\{/g)) {
    for (const selector of selectors!.split(',')) {
      const match = SHELL_SELECTOR.exec(selector.trim());
      if (!match) reasons.push(`the selector ${selector.trim().slice(0, 60)}`);
      else if (match[1] && !partIds.includes(match[1])) reasons.push(`an unknown part, ${match[1]}`);
    }
  }
  return reasons;
}
