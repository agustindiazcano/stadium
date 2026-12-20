import type { Section } from './bowl'

// Capacity by stand and level as published by the club's infrastructure
// management around 2023 (figures relayed to us, not checked seat by seat).
// The 3D rows are a reconstruction and do not add up to these numbers, so
// the UI shows them as reference only. Belgrano has no figure for its Baja
// inferior. Order: San Martín, Centenario, Belgrano, Sívori; then Baja
// inferior, Baja, Media, Alta, as in bowl.ts.
const figures: (number | null)[][] = [
  [2465, 3590, 2043, 8488],
  [5376, 6624, 2879, 9652],
  [null, 3238, 632, 8298],
  [5474, 6526, 5183, 9707],
]
export const officialTotal = 85018
export const capacitySource = 'Gerencia de Infraestructura de River, c. 2023'

// The only gates published per sector so far.
const gates: Record<string, string> = {
  'CENT': 'K, L y M bis',
  '1-3': 'I, J y M',
}

const number = (n: number) => n.toLocaleString('es-AR')

export function sectionFacts(section: Section, _english = false) {
  const { stand, tier, kind } = section
  // The standing ends are one sector over both lower levels.
  const value = kind === 'standing'
    ? (figures[stand][0] ?? 0) + (figures[stand][1] ?? 0)
    : kind === 'accessible' ? null : figures[stand][tier]
  return {
    detail: '',
    capacity: value === null ? null : number(value),
    kind: kind === 'standing' ? 'De pie, sin numerar' : kind === 'accessible' ? 'Plataforma para sillas de ruedas' : 'Butaca numerada',
    gates: gates[section.code] ?? gates[`${stand}-${tier}`] ?? null,
  }
}

export const totalLabel = number(officialTotal)
