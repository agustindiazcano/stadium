import type {Section} from '../../src/places'

// AFA public access guide, March 2026. Actual match assignments may change.
const gates: Record<string,string> = {
  SB:'4 / 8', SM:'6 / 7', SA:'6B', NB:'11', NM:'12 / 14', NA:'11B / 13',
  M:'3 / 5', K:'15', P:'5B', PMR:'9',
}

// No reliable public section-by-section capacities. Never treat the model
// totals as the stadium's authorized capacity.
export const capacitySource = 'Boca Juniors · AFA'
export const totalLabel = ''

export function sectionFacts(s: Section, en=false) {
  const standing = s.kind==='standing', platform=s.kind==='accessible'
  const gate = gates[s.code] ?? (s.stand>=3 ? '9 / 10 / 9B / 10B' :
    ['2 / 19','1 / 3 / 20','1 / 20'][s.tier])
  const kind = standing ? (en?'Unassigned standing area':'Popular sin numerar') :
    platform ? (en?'Wheelchair spaces':'Sillas de ruedas') :
    s.stand===4 ? (en?'Box seating':'Palco') : (en?'Reserved seating':'Platea numerada')
  const detail = standing ? ['La zona y el punto son referencias para la vista.','Zone and spot are viewing references.'] :
    platform ? ['Plataforma y puntos estimados.','Estimated platform and spots.'] :
    s.stand===3 ? ['Rangos del club por lado. División en bloques estimada.','Club seat ranges per side. Block divisions are estimates.'] :
    s.stand===4 && s.tier!==7 ? ['Rangos de palcos del club. Butacas interiores estimadas.','Club box ranges. Interior seating is estimated.'] :
    s.code==='M' ? ['Filas 0 a 7 según el club. Butacas estimadas.','Club rows 0–7. Estimated seat numbers.'] :
    s.stand===0 && s.tier===0 ? ['Referencia de la L central del club, filas 1 a 22. Numeración estimada.','Club reference for central L, rows 1–22. Estimated numbering.'] :
    ['Filas y numeración reconstruidas.','Rows and numbering are reconstructed.']
  return {capacity:null as string|null, kind, gates:gate, detail:detail[en?1:0]}
}
