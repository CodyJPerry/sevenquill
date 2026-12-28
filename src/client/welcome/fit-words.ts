const SMALLEST = 24, LEAST_BELIEF = 76, GAP = 14;

/** Some typefaces are far wider than others, so each headline shrinks until it clears the buttons below it. */
export function fitWords(layer: HTMLElement, desk: HTMLElement) {
  const big = layer.querySelector<HTMLElement>('.opening-big')!, who = layer.querySelector<HTMLElement>('.opening-who')!, belief = who.querySelector('span')!;
  const room = () => desk.offsetTop - GAP - (who.offsetTop + who.querySelector('b')!.offsetHeight + 4);
  big.style.fontSize = '';
  let size = parseFloat(getComputedStyle(big).fontSize);
  while (size > SMALLEST && (room() < LEAST_BELIEF || big.scrollWidth > big.clientWidth)) big.style.fontSize = `${(size -= 2)}px`;
  belief.style.webkitLineClamp = String(Math.max(1, Math.floor(room() / parseFloat(getComputedStyle(belief).lineHeight))));
}
