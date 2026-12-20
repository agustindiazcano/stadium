import type {Place, Point} from './places'

export const EYES = 1.73
type Position = {x: number, z: number}
export type Motion = {forward: number, right: number, up: number, run: boolean}

export function walkingOn(standFloor: (place: Place, x: number, z: number) => Point,
  insideField: (x: number, z: number) => boolean, step: number) {
  return function walk(position: Position, yaw: number, motion: Motion, seconds: number, place?: Place): Point {
    const {forward, right, run} = motion
    const speed = place ? (run ? 5 : 2.75) : (run ? 8 : 4.5)
    const distance = speed * seconds / Math.max(1, Math.hypot(forward, right))
    // Substeps make diagonal sliding consistent even when a frame is slow.
    const count = Math.max(1, Math.ceil(distance / (step / 4)))
    const dx = (Math.sin(yaw) * forward - Math.cos(yaw) * right) * distance / count
    const dz = (Math.cos(yaw) * forward + Math.sin(yaw) * right) * distance / count
    let {x, z} = position
    let y = EYES
    for (let i = 0; i < count; i++) {
      if (place) [x, y, z] = standFloor(place, x + dx, z + dz)
      else {
        if (insideField(x + dx, z)) x += dx
        if (insideField(x, z + dz)) z += dz
      }
    }
    return [x, y, z]
  }
}
