import {GLASS, FLOOR} from './stadium'
import {oval, PI} from './bowl'
import {TUNNEL_FLOOR} from './perimeter'
import type {View} from './viewer'

// Inside the glazed lounges: a seat at the back of the central San Martín box,
// and a table in each restaurant.
export const interiors: Partial<Record<View, [number, number, number]>> = {
  palco: oval(.012, GLASS + 3.1, FLOOR + 1.95),
  // Seated on Banda's lower tier, behind the window tables; the rail at the
  // step stays behind the camera.
  banda: oval(PI/2 + .04, GLASS + 2.75, FLOOR + 1.22),
  bodegon: oval(PI - .06, GLASS + 4.4, FLOOR + 1.2),
  // The coach's seat: Centenario-side bench, nearest the halfway line.
  banco: [-7.88, .95, 41.64],
  // Down in the players' tunnel, facing the stairs up to the pitch.
  tunel: [3.32, TUNNEL_FLOOR + 1.68, 48.6],
}

export const loungeView: Record<string, View> = {
  'Palcos San Martín': 'palco', 'Banda · Centenario Media': 'banda', 'Bodegón 1901 · Belgrano': 'bodegon',
}
export const air: [number,number,number] = [-19,165,-86]
export const airAngles = [.24,-1.06]
export const fieldAngles = [1.23,.118]
export const exterior = {yaw: -1.59, x: 199, z: 176, offset: 0, target: 25}
