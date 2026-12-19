import {boundaries, crown, ellipseX, ellipseZ, oval, PI, stands} from './bowl'

// The selector diagram exaggerates the shallow tiers to make them tappable.
// This plan uses the camera's metre coordinates, with San Martín at the top.
function plan() {
  const edge = (angle: number, depth: number) => {
    const [x, , z] = oval(angle, depth, 0)
    return `${-x} ${-z}`
  }
  const ring = (depth: number, fill: string) =>
    `<ellipse rx="${ellipseX + depth}" ry="${ellipseZ + depth}" fill="${fill}"/>`
  const cuts: string[] = []
  for (const [tier, a, b] of [[1, 0, 12], [2, 12, 22], [3, 22, crown]]) {
    for (let stand = 0; stand < 4; stand++) {
      for (const angle of boundaries(tier, stand).slice(0, -1)) {
        cuts.push(`M${edge(angle, a)}L${edge(angle, b)}`)
      }
    }
  }
  for (const stand of [0, 2]) {
    const sign = stand === 0 ? 1 : -1
    for (const x of boundaries(0, stand).slice(1, -1)) {
      const z = ellipseZ * Math.sqrt(1 - (x / ellipseX) ** 2)
      cuts.push(`M${x * sign} ${-43.5 * sign}V${-z * sign}`)
    }
  }
  return `<g stroke="#171b22" stroke-width="2.3">
    ${ring(crown, '#929ba5')}${ring(22, '#677281')}${ring(12, '#a7afb8')}${ring(0, '#808b98')}
    <path d="${cuts.join('')}M-62.5 -29.5H-72 M62.5 -29.5H72 M-62.5 29.5H-72 M62.5 29.5H72"/>
    <rect x="-62.5" y="-43.5" width="125" height="87" rx="14" fill="#21272f"/>
    <rect x="-57.5" y="-38.5" width="115" height="77" rx="3" fill="#34805b" stroke="none"/>
    <path d="M-45 -34v68M-25 -34v68M-5 -34v68M15 -34v68M35 -34v68" stroke="#fff" opacity=".08" stroke-width="10"/>
    <g stroke="#e6f7ec" stroke-width="1.6" fill="none">
      <rect x="-52.5" y="-34" width="105" height="68"/>
      <path d="M0 -34v68M-52.5 -20H-36v40h-16.5M52.5 -20H36v40h16.5 M-52.5 -9h5v18h-5M52.5 -9h-5v18h5"/>
      <circle r="9.15"/>
    </g>
  </g>`
}

type Eye = {x: number, z: number}

export function createMinimap(button: HTMLElement) {
  const labels = stands.map((name, i) =>
    `<text transform="translate(${[0, 136, 0, -136][i]},${[-111, 0, 113, 0][i]}) rotate(${[0, 90, 0, -90][i]})">${name.toUpperCase()}</text>`)
  button.innerHTML = `<svg viewBox="-147 -123 294 246" aria-hidden="true">
    <defs>
      <radialGradient id="sight"><stop stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/></radialGradient>
    </defs>
    <g id="mini-ground">${plan()}</g>
    <g id="mini-player">
      <path id="mini-cone" fill="url(#sight)" stroke="#fff" stroke-width="1.4" stroke-opacity=".72"/>
      <path d="M0 -21 8 -9 0 -11 -8 -9Z" fill="white" stroke="#15191c" stroke-width="1.3"/>
      <circle r="10" fill="#15191c" opacity=".4"/><circle r="6.7" stroke="#fff" stroke-width="3.3" fill="#e4002b"/>
    </g>
    <g text-anchor="middle" dominant-baseline="central" fill="#f7f7f7">${labels.join('')}</g>
  </svg><span id="mini-distance"></span>`
  const ground = button.querySelector('#mini-ground')!
  const player = button.querySelector('#mini-player')!
  const cone = button.querySelector('#mini-cone')!
  const meter = button.querySelector('#mini-distance')!
  button.addEventListener('click', () => {
    const expanded = button.getAttribute('aria-expanded') !== 'true'
    button.setAttribute('aria-expanded', String(expanded))
    button.title = expanded ? 'Reducir minimapa' : 'Ampliar minimapa'
  })
  let previousFov = 0, previousScale = 0, previousMeters = -1, previousPose = ''
  // Update only the marker transform while moving. The map never needs
  // its own frame loop or a second WebGL render of the stadium.
  return ({x, z}: Eye, yaw: number, horizontalFov: number) => {
    const scale = 1 / Math.max(1, Math.hypot(x / 125, z / 104))
    const meters = Math.round(Math.hypot(x, z))
    const pose = `translate(${(-x * scale).toFixed(2)} ${(-z * scale).toFixed(2)}) rotate(${(-yaw * 180 / PI).toFixed(1)})`
    if (pose !== previousPose) {
      previousPose = pose
      player.setAttribute('transform', pose)
    }
    if (scale !== previousScale) {
      previousScale = scale
      ground.setAttribute('transform', `scale(${scale})`)
    }
    if (horizontalFov !== previousFov) {
      previousFov = horizontalFov
      const dx = 64 * Math.sin(horizontalFov / 2), dy = -64 * Math.cos(horizontalFov / 2)
      cone.setAttribute('d', `M0 0L${-dx} ${dy}A64 64 0 0 1 ${dx} ${dy}Z`)
    }
    if (meters !== previousMeters) {
      previousMeters = meters
      meter.textContent = `${meters} m al centro`
    }
  }
}
