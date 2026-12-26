import {alongRow, bajaWalls, bend, boundaries, clamp, ellipseX, ellipseZ, flatEnd, flatSide, lowerDivider, oval, ovalSpeed, PI, rowCounts, stairTop, step, tierProfile} from './bowl'
import type {Place, Point} from './bowl'

import {EYES, walkingOn} from './movement'
export {EYES} from './movement'
export type {Motion} from './movement'
const clearance = .24
const openings = [2, 3].map(tier => [0, 1, 2, 3].flatMap(stand =>
  boundaries(tier, stand).slice(tier === 2 ? 1 : 0, -1)))

export function walkingTier(place: Place) {
  // The standing sector spans both the straight end and the curved rows above it.
  return place.kind === 'standing' && place.row < 3 ? 0 : place.section.tier
}

// Inverse of oval(). Both axes grow by the same distance, so an ordinary
// radial scale would put the camera a few steps off in the corners.
export function ovalCoords(x: number, z: number) {
  let depth = Math.hypot(x, z) - (ellipseX + ellipseZ) / 2
  for (let i = 0; i < 4; i++) {
    const rx = ellipseX + depth, rz = ellipseZ + depth
    const u = (x / rx) ** 2, v = (z / rz) ** 2
    depth += (u + v - 1) / (2 * (u / rx + v / rz))
  }
  return {depth, angle: Math.atan2(-x / (ellipseX + depth), z / (ellipseZ + depth))}
}

// Interpolate between tread centres. Elevation depends only on where the
// player stands, never on gait, speed or elapsed time.
function heightAt(tier: number, depth: number, stand?: number) {
  const first = tierProfile(tier, 0).depth
  const pitch = tierProfile(tier, 1).depth - first
  const row = clamp((depth - first) / pitch - .5, 0, rowCounts[tier] - 1)
  return tierProfile(tier, row, stand).height + EYES
}

// Keep the walker on the side of the partition where they stood up.
// Only the glass limits access from the standing terraces.
function bajaAngle(place: Place, angle: number, depth: number) {
  const {stand, start, end} = place.section
  const origin = (start + end) / 2
  for (const {angle: at, offset, half, glass} of bajaWalls) {
    if (stand !== 0 && !glass) continue
    const limit = half + clearance
    if (stand === 0 && Math.abs(origin) < at) {
      const inside = alongRow(at, depth, offset - limit)
      angle = clamp(angle, -inside, inside)
    } else {
      const sign = stand === 0 ? Math.sign(origin) : Math.sign(angle) || 1
      angle = sign * Math.max(sign * angle, alongRow(at, depth, offset + limit))
    }
  }
  return angle
}

function lowerFloor({section: {stand, start, end}}: Place, x: number, z: number): Point {
  // The dividing walls run from the fence to the elliptical retaining wall.
  if (stand % 2) {
    z = clamp(z, -flatEnd + .4, flatEnd - .4)
    x = (stand === 1 ? -1 : 1) * Math.max(Math.abs(x), flatSide + bend + clearance)
  } else {
    z = (stand === 0 ? 1 : -1) * Math.max(Math.abs(z), flatEnd + .4)
    if (stand === 0) {
      const origin = -(start + end) / 2
      const {x: at, half} = lowerDivider
      const edge = at - half - clearance
      if (Math.abs(origin) < at) x = clamp(x, -edge, edge)
      else x = Math.sign(origin) * Math.max(Math.sign(origin) * x, at + half + clearance)
    }
  }
  const radius = Math.hypot(x / (ellipseX - clearance), z / (ellipseZ - clearance))
  if (radius > 1) { x /= radius; z /= radius }
  const cx = clamp(x, -flatSide, flatSide), cz = clamp(z, -flatEnd, flatEnd)
  const r = Math.hypot(x - cx, z - cz)
  const depth = Math.max(clearance, r - bend)
  const scale = (bend + depth) / r
  return [cx + (x - cx) * scale, heightAt(0, depth), cz + (z - cz) * scale]
}

export function standFloor(place: Place, x: number, z: number): Point {
  const tier = walkingTier(place)
  if (!tier) return lowerFloor(place, x, z)
  let {depth, angle} = ovalCoords(x, z)
  const front = tierProfile(tier, 0).depth + clearance
  const back = tierProfile(tier, rowCounts[tier]).depth - clearance
  depth = clamp(depth, front, back)
  if (tier === 1) angle = bajaAngle(place, angle, depth)

  // Slide around the walled stairwells instead of walking across an opening.
  if (tier >= 2) {
    const start = tier === 3 ? tierProfile(3, 8).depth - clearance : -Infinity
    const end = tierProfile(tier, tier === 3 ? 17 : stairTop).depth + clearance
    if (depth > start && depth < end) {
      const speed = ovalSpeed(angle, depth)
      const half = tier === 3 ? 1.85 / 105 + clearance / speed : .8 / (speed - depth + 13.25) + clearance / speed
      for (const at of openings[tier - 2]) {
        const delta = angle - at - Math.round((angle - at) / (2 * PI)) * 2 * PI
        const along = (half - Math.abs(delta)) * speed
        if (along <= 0) continue
        if (along < Math.min(depth - start, end - depth)) angle += (delta < 0 ? -1 : 1) * along / speed
        else depth = depth - start < end - depth ? start : end
        break
      }
    }
  }
  return oval(angle, depth, heightAt(tier, depth, place.section.stand))
}

// Keep a body-width gap to the goal frames, LED boards and dugouts.
function insideField(x: number, z: number) {
  x = Math.abs(x)
  z = Math.abs(z)
  return x <= 57.95 && z <= 38.25 && x + z <= 94.65 &&
    !(x > 52.1 && x < 55.95 && z < 4.4)
}

export const walk = walkingOn(standFloor, insideField, step)
