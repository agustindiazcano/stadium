// Options of the graphics panel and their presets. Pure data, so the
// tests can check that adding a level leaves the others untouched.

/** `resolution` multiplies the pixel ratio; `ultra` raises the detail below. */
export type Graphics = {
  resolution: number, occlusion: boolean, shadows: boolean, bloom: boolean,
  grass: boolean, aircraft: boolean, signs: boolean, seatDetail: boolean,
  ultra: boolean,
  /** The neighbourhood from inside the stadium, where the stands leave it in sight. */
  city: boolean,
}

export const RESOLUTIONS = [.5, .75, 1, 1.5]

const high: Graphics = {resolution: 1, occlusion: true, shadows: true, bloom: true, grass: true, aircraft: true, signs: true, seatDetail: true, ultra: false, city: true}
export const presets: Record<'low' | 'medium' | 'high' | 'ultra', Graphics> = {
  low: {resolution: .75, occlusion: false, shadows: false, bloom: false, grass: false, aircraft: true, signs: true, seatDetail: false, ultra: false, city: false},
  medium: {resolution: 1, occlusion: false, shadows: true, bloom: true, grass: true, aircraft: true, signs: true, seatDetail: false, ultra: false, city: false},
  high,
  // Opt-in: 1.5 times the pixels on each axis is 2.25 times the fragment
  // work, too much to impose on anyone.
  ultra: {...high, resolution: 1.5, ultra: true},
}

/** Saved settings (JSON) merged over the device's default preset. */
export function parseGraphics(saved: string | null, lite: boolean): Graphics {
  const fallback = presets[lite ? 'low' : 'high']
  try {
    const value = JSON.parse(saved ?? 'null')
    if (value && typeof value === 'object') {
      const merged = {...fallback} as Record<string, unknown>
      for (const k of Object.keys(fallback) as (keyof Graphics)[]) {
        if (typeof value[k] === typeof fallback[k]) merged[k] = value[k]
      }
      // Before this option existed, only the high preset enabled occlusion.
      if (typeof value.seatDetail !== 'boolean') merged.seatDetail = merged.occlusion
      // Nor this one: it comes with Alta (the only level with occlusion).
      if (typeof value.city !== 'boolean') merged.city = merged.occlusion
      if (RESOLUTIONS.includes(merged.resolution as number)) return merged as unknown as Graphics
    }
  } catch { /* corrupt or blocked storage: use the default */ }
  return {...fallback}
}

/**
 * What the ultra switch changes. The sun's shadow camera spans 268 m, so a
 * 2048 map has 13 cm texels and a 4096 one 6.5 cm: railings and seat backs
 * get their own shadow edge. The normal offset that hides acne is about
 * one texel, so it scales with the texel.
 */
export function detailFor(ultra: boolean) {
  const shadowSize = ultra ? 4096 : 2048
  return {
    shadowSize,
    normalBias: .072 * 2048 / shadowSize,
    aoSamples: ultra ? 16 : 12,
    // Seats with "more detail": full model and medium model ranges (m).
    seatRanges: ultra ? [8, 32] as const : [5.5, 22] as const,
    anisotropy: ultra ? 16 : 8,
  }
}

/**
 * Whether a view draws the neighbourhood. Outside views always do. From
 * inside, River's bowl hides it entirely; from Boca's stands streets and
 * roofs stay in sight, worth their cost from Alta up.
 */
export function showsCity(view: string, fromSeats: boolean, city: boolean) {
  return view === 'air' || view === 'free' || view === 'exterior' || fromSeats && city
}
