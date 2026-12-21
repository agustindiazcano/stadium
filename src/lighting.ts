// Light levels for day, dusk and night, shared by both stadiums.
//
// The balance between sun and sky follows clear-sky measurements rather than
// taste: with the sun at 55° the sky gives about 15 % of the light on a
// horizontal surface, and with the sun at 15° about 40 %. An earlier rig had
// the sky nearly as strong as the sun (1 : 1.1 by day), and on top of it
// scene.environment lit every Lambert surface with an unshadowed room light,
// so shaded surfaces looked as if they stood in the open.
//
// The hemisphere's ground half is light thrown back by the sunlit pitch and
// stands: their albedo (about 0.22, grass and concrete together) times the
// global horizontal light. The sky half is the clear-sky share above.
//
// Two limits hold the levels in place. A white wall square to the sun gets
// the sun plus half of sky and ground; that sum stays at or below PEAK, the
// level at which sunlit concrete was measured well under the bloom
// threshold (3.6). Exposure is
// set per mode so the sunlit pitch keeps its brightness on screen; it acts
// after bloom, so it cannot make anything glow.

type Vec = [number, number, number]
export type Rig = {
  sun: {position: Vec, color: number, intensity: number}
  // Colours, and the irradiance each half of the hemisphere delivers.
  hemisphere: {sky: number, ground: number, skyLight: number, groundLight: number}
  fill: {position: Vec, color: number, intensity: number}
  // Strength of the studio reflections on physically based materials.
  environment: number
  exposure: number
}

export const PEAK = 4.15
export const ALBEDO = .22
const fill: Vec = [-45, 96, -31]

export const rig: Rig[] = [
  { // Day: sun at 55°, sky 16 % of global horizontal.
    sun: {position: [128, 302, 166], color: 0xfff5e8, intensity: 3.45},
    hemisphere: {sky: 0xf4f8ff, ground: 0xc2bfb2, skyLight: .48, groundLight: .75},
    fill: {position: fill, color: 0xeaf3ff, intensity: .08},
    environment: 1, exposure: 1.2,
  },
  { // Dusk: sun at 15.5°, sky 42 % of global horizontal.
    sun: {position: [128, 58, 166], color: 0xffb778, intensity: 3.35},
    hemisphere: {sky: 0xfff2ed, ground: 0xaf9f99, skyLight: .55, groundLight: .34},
    fill: {position: fill, color: 0xffedde, intensity: .11},
    environment: .85, exposure: 1.6,
  },
  { // Night: the floodlights carry the scene; moon and sky stay faint.
    sun: {position: [128, 235, 166], color: 0xeef4ff, intensity: .35},
    hemisphere: {sky: 0x9fb2db, ground: 0x3b4256, skyLight: .2, groundLight: .2},
    fill: {position: fill, color: 0xdfeaff, intensity: .12},
    environment: .35, exposure: 1.08,
  },
]
