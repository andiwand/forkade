/** Whether somebody looks where they aim because of what is fixed to them, as with a tray or a kart. A mark over the head or a
 *  ring at the feet is the same from all sides: who has only that looks where they walk. */
export function turnsBearer(to: readonly (number | undefined)[], size: readonly number[]): boolean {
  const [, x = 0, y = 0, z = 0, , , walks] = to;
  // Carried along: who has it looks where they walk.
  if (walks) return false;
  return !!x || !!z || (y < 1.4 && size[1]! > 0.15);
}
