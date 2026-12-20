// Metres. The centre and axes come from OSM pitch 105653198.
// +x points to the Norte end, +z to Del Valle Iberlucea. The paired
// samples follow the two edges of grandstand 369948707 (ODbL). The
// interpolation, corners and vertical profile are a reconstruction.
export type Point = [number, number, number]
export const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n))
export const PI = Math.PI
export const blue = 0x104787, gold = 0xffbc08, navy = 0x082b5a
export const outer = 36
export const end = 18

// Each cross section runs from the pitch-side boundary to the back of the
// third tier. In particular, the north end is deeper than the south end.
const rails = [
  [-56.1,35.4, -88.9,35.4], [-58.6,22, -90.9,22.8],
  [-59.6,0, -91.6,0], [-58.8,-16, -90.4,-17.7],
  [-57.1,-28.5, -89,-37], [-55.7,-34.7, -83.8,-55.3],
  [-52.3,-36.9, -71.7,-67.6], [-41,-39.5, -53.2,-74.3],
  [-24.5,-41.3, -31,-77.9], [0,-42.3, 0,-79.1],
  [24.5,-41.35, 32.3,-78.1], [41,-39.8, 56,-75.4],
  [52.7,-37, 75.2,-70.5], [55.8,-34.9, 88.4,-57.6],
  [58,-28.4, 94.2,-36], [60.1,-16, 96.4,-16.8],
  [60.7,0, 96.8,0], [59.3,22, 95.7,22], [57.1,35.4, 93.9,35.4],
]

// Shape-preserving cubic Hermite interpolation. Limiting tangents matters at
// the very tight corners near the flags, where an overshoot folds the steps.
const slopes = rails.map((p, i) => p.map((v, j) => {
  const left = v - (rails[i-1]?.[j] ?? v)
  const right = (rails[i+1]?.[j] ?? v) - v
  if (i === 0 || i === end) return left + right
  return left * right > 0 ? 2 * left * right / (left + right) : 0
}))

export function position(s: number, depth: number, y: number): Point {
  const i = clamp(Math.floor(s), 0, end-1), t = s - i
  const a = t*t*(3-2*t), b = t*(t-1)*(t-1), c = t*t*(t-1)
  const at = (k: number) => (1-a)*rails[i][k] + a*rails[i+1][k] + b*slopes[i][k] + c*slopes[i+1][k]
  const f = depth/outer
  return [(1-f)*at(0)+f*at(2), y, (1-f)*at(1)+f*at(3)]
}

export function yawAt(s: number, depth: number) {
  const [x,,z] = position(s - .0001, depth, 0)
  const [u,,v] = position(s + .0001, depth, 0)
  return Math.atan2(v-z, x-u)
}

// A row uses the same arc-length scale for seats, steps and the widths of
// access openings. Uniform increments of s would crowd the corners.
export function arc(start: number, stop: number, depth: number) {
  const n = Math.max(6, Math.ceil((stop-start)*28))
  const ds = (stop-start)/n
  const d = [0]
  let p = position(start,depth,0)
  for (let j=1; j<=n; j++) {
    const q = position(start + j*ds,depth,0)
    d.push(d[j-1] + Math.hypot(q[0]-p[0],q[2]-p[2]))
    p = q
  }
  return {
    length:d[n],
    at(m: number) {
      let a=0, b=n
      while (b-a>1) {
        const mid = (a+b)>>1
        if (d[mid]<m) a=mid
        else b=mid
      }
      return start + ds*(a+clamp((m-d[a])/(d[b]-d[a]),0,1))
    },
  }
}

export const tiers = [
  {start:0, rows:22, step:.78, base:.97, rise:.235, curve:.0027},
  {start:10.1, rows:24, step:.74, base:10.7, rise:.365, curve:.0015},
  {start:18.1, rows:24, step:.72, base:22.4, rise:.487, curve:.0013},
]
export function profile(tier: number, i: number) {
  const {start, step, base, rise, curve} = tiers[tier]
  return {depth:start + i*step, y:base+i*(rise+curve*i)}
}
export const rear = (tier: number) => profile(tier,tiers[tier].rows)
export const height = rear(2).y
export const prefFront = 37.65
export const prefY = (row: number) => 2.92 + row*.335
export const prefZ = (row: number) => prefFront + .765*row
export const boxY = (floor: number) => 7.25 + 4.35*floor
export const boxCount = (floor: number) => floor === 1 ? 22 : 24
export const boxFront = 38.05
export const boxWidth = (floor: number) => 48/boxCount(floor)

// s=0 at the south end of the boxes. Each record is also a partition on
// the SVG plan. Suffixes are the sub-sectors of the club's access map.
export const spans: [string, number, number][][] = [
  [
    ['SB',0,4.94], ['LID',4.94,6.66], ['LIC',6.66,8.09], ['LII',8.09,9],
    ['LPD',9,10.05], ['LPC',10.05,11.47], ['LPI',11.47,13.06], ['NB',13.06,18],
  ],
  [
    ['SM',0,3.09], ['M',3.09,4.12], ['CD',4.12,5.28], ['CI',5.28,6.53],
    ['AD',6.53,7.33], ['AC',7.33,8.04], ['AI',8.04,8.68], ['OF',8.68,9.32],
    ['BD',9.32,9.96], ['BC',9.96,10.67], ['BI',10.67,11.47], ['DD',11.47,12.72],
    ['DI',12.72,13.88], ['NM',13.88,18],
  ],
  [
    ['SA',0,2.85], ['P',2.85,4.16], ['I',4.16,6.83], ['J',6.83,8.46],
    ['F',8.46,9.54], ['G',9.54,11.17], ['H',11.17,13.84],
    ['K',13.84,14.8], ['NA',14.8,18],
  ],
]
export const isPopular = (code: string) => /^(N|S)[BMA]$/.test(code)
export const aisleCuts: Record<string,number[]> = {
  LID:[5.95], LIC:[7.46], LII:[8.52], LPD:[9.53], LPC:[10.77], LPI:[12.04],
  I:[5.27,6.1], J:[7.43,8.02], F:[9], G:[9.98,10.57], H:[11.9,12.73],
}
export const gap = (tier: number, row: number) =>
  (tier===2 && row>=7 && row<13) || (tier===0 && row>=15 && row<20) ? 1.46 : .63
export function strips(tier: number) {
  return spans[tier].flatMap(([code,a,b])=>{
    const cuts = [a,...(aisleCuts[code] ?? []),b]
    return cuts.slice(1).map((stop,j)=>({code,a:cuts[j],b:stop}))
  })
}
