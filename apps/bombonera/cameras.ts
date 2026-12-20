import type {View} from '../../src/viewer'
import type {Point} from './layout'
import {boxY,position,profile} from './layout'

const press = profile(1,20)
export const interiors: Partial<Record<View,Point>> = {
  palco: [1,boxY(0)+1.63,40.52],
  prensa: position(9,press.depth+1.28,press.y+1.58),
  torre: [52.3,boxY(3)+1.7,38.05],
  banco: [-7.6,1.18,36.97],
  tunel: [0,1.68,42.4],
}
export const loungeView: Record<string,View> = {
  'Cabinas de prensa':'prensa', 'Torre Norte':'torre',
}
export const air: Point=[-54,127,91]
export const airAngles = [2.596,-.851]
export const fieldAngles = [2.71,.19]
export const exterior = {yaw: 1.61, x: 154, z: 132, offset: -14, target: 19}
