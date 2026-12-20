import type { Barrio, District } from './city'

// In Núñez the club grounds separate the bowl from the surrounding blocks.
export function neighbourhood({ buildings, trees }: Barrio): District {
  return { buildings, trees }
}
