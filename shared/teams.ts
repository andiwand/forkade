/** The teams of a game that names none, and those of a whole game night. */
export const TWO = [
  { name: 'Red', color: '#ff5d5d' },
  { name: 'Blue', color: '#3f8cff' },
];

/** Who plays for which team: what is given stays, everybody else goes where the fewest are. */
export function fillTeams(given: readonly (number | null | undefined)[], teams: number): number[] {
  const size = Array.from({ length: teams }, () => 0);
  const known = given.map((t) => (typeof t === 'number' && t >= 0 && t < teams ? Math.floor(t) : -1));
  for (const t of known) if (t >= 0) size[t]!++;
  return known.map((t) => {
    if (t >= 0) return t;
    const least = size.indexOf(Math.min(...size));
    size[least]!++;
    return least;
  });
}
