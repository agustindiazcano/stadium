import type { Barrio, District } from '../../src/city'
import { buildHouses } from './houses'

export function neighbourhood(data: Barrio): District {
  const near: Barrio['buildings'] = [], buildings: Barrio['buildings'] = []
  for (const building of data.buildings) {
    // Keep each footprint intact, even where a terrace straddles the cutoff.
    const detailed = building.pts.some(([x,z]) => x*x + z*z <= 225*225)
    if (detailed) near.push(building)
    else buildings.push(building)
  }
  const houses = buildHouses(near, data.roads)
  return { ...houses, buildings, trees: data.trees }
}
