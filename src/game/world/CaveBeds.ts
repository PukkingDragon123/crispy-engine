// The Glass Hollow's bedding: one world-space function for the rock's beds, shared by the generator
// (world/CaveGen.ts cuts every wall ledge along a bedding plane) and the terrain shader (world/Terrain.ts
// paints the beds, their partings and lips across block seams, treads and the vault alike). Beds of
// uneven thickness (about 0.45 to 1.8 m) dip gently east and sag in long swells, so a bed runs on
// round corners and from one ledge to the next instead of starting again on every block.

/** the beds' dip and sag (m added to the height) */
const dip = (x: number, z: number) => 0.035 * x - 0.018 * z + 1.6 * Math.sin(x * 0.043 + 0.7) * Math.sin(z * 0.037 - 1.1) + 0.45 * Math.sin(x * 0.11 + z * 0.07 + 2.0);

/** the bed coordinate at a world point: its integer part names the bed, a whole number is a parting */
export function caveBedU(x: number, y: number, z: number) {
  const yy = y + dip(x, z);
  const a = 0.5 + 0.15 * Math.sin(x * 0.051 - z * 0.033);
  return yy * 1.3 + a * Math.sin(yy * 0.7) + 0.18 * Math.sin(yy * 1.9 + 1.3);
}

/** the height of the bedding plane nearest to y at (x, z): a ledge cut along it */
export function caveBedSnap(x: number, y: number, z: number) {
  const t = Math.round(caveBedU(x, y, z));
  for (let i = 0; i < 3; i++) {
    const u = caveBedU(x, y, z);
    const du = (caveBedU(x, y + 0.04, z) - u) / 0.04;
    y += (t - u) / Math.max(0.3, du);
  }
  return y;
}

/** GLSL twin of caveBedU (the same numbers) */
export const CAVE_BED_GLSL = /* glsl */ `
float caveBedU(vec3 p) {
  float yy = p.y + 0.035 * p.x - 0.018 * p.z + 1.6 * sin(p.x * 0.043 + 0.7) * sin(p.z * 0.037 - 1.1) + 0.45 * sin(p.x * 0.11 + p.z * 0.07 + 2.0);
  float a = 0.5 + 0.15 * sin(p.x * 0.051 - p.z * 0.033);
  return yy * 1.3 + a * sin(yy * 0.7) + 0.18 * sin(yy * 1.9 + 1.3);
}
`;
