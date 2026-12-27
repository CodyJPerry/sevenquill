import { aboveSpotBelow } from './build-page';

/** Where a section lands one place higher, as the list of sections above it. Null when it can't go higher: the header stays first. */
export function spotOneUp(order: readonly string[], section: string): string[] | null {
  const index = order.indexOf(section);
  return index < 2 ? null : spotBelow(order, section, order[index - 2]!);
}

/** Where a section lands one place lower, or null when it's already last or is the header. */
export function spotOneDown(order: readonly string[], section: string): string[] | null {
  const index = order.indexOf(section);
  return index < 1 || index === order.length - 1 ? null : spotBelow(order, section, order[index + 1]!);
}

function spotBelow(order: readonly string[], moving: string, neighbor: string): string[] {
  return aboveSpotBelow(order.filter(id => id !== moving), neighbor);
}
