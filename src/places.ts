import type {Seat} from './seats'

export type Point = [number, number, number]
export type Kind = 'seat' | 'standing' | 'accessible'
export interface Place extends Seat {
  section: Section
  row: number
  kind: Kind
}
export interface Row {
  index: number
  places: Place[]
}
export interface Section {
  code: string
  stand: number
  tier: number
  start: number
  end: number
  rows: Row[]
  kind: Kind
}
export interface Bowl {
  sections: Section[]
  locations: Place[]
  seats: Place[]
}

export function eyeHeight(place: Place) {
  return place.kind === 'standing' ? 1.64 : 1.16
}

export function findPlace(bowl: Bowl, code: string, row: number, number: number) {
  const section = bowl.sections.find(item => item.code === code)
  return section?.rows.find(item => item.index === row)?.places.find(place => place.number === number)
}
