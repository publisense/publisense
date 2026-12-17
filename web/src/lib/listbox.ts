/**
 * Arrow-key movement through a combobox's options, shared by the search palette and
 * Home's hero search: Down from nothing picks the first, Up from nothing the last, and
 * both wrap around. -1 when there is nothing to pick.
 */
export function stepActive(active: number, dir: 1 | -1, count: number): number {
  if (count <= 0) return -1;
  if (active < 0) return dir > 0 ? 0 : count - 1;
  return (active + dir + count) % count;
}
