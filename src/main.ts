import './style.css'
import {site} from '@ground/identity'
import {buildBowl, findPlace, locationTitle, placeLabel, sectionName, standNames, tierName, startingPlace, isBox} from '@ground/bowl'
import type {Place, Section} from '@ground/bowl'
import {stadiumMap} from '@ground/map'
import {createMinimap} from '@ground/minimap'
import {capacitySource, sectionFacts, totalLabel} from '@ground/capacity'
import {createViewer, walking} from './viewer'
import type {Graphics, View} from './viewer'
import {HINCHADA, PARTS, type Parts} from './celebration'
import {dict, loadLang, saveLang} from './i18n'
import type {Lang} from './i18n'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const icons: Record<string, string> = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  sunset: '<path d="M4 18h16M7 18a5 5 0 0 1 10 0M12 4v4M5 9l2 2M19 9l-2 2M2 14h2M20 14h2"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  collapse: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  pin: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.500-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',
  orbit: '<ellipse cx="12" cy="12" rx="9" ry="4"/><circle cx="12" cy="12" r="2.5"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.500h.01"/>',
  seat: '<path d="M7 4h8l1 8H6zM5 12h13v4H5zM7 16v4M16 16v4"/>',
  party: '<path d="M12 3v4m0 10v4M3 12h4m10 0h4M5.6 5.6l2.8 2.8m7.2 7.2 2.8 2.8M5.6 18.4l2.8-2.8m7.2-7.2 2.8-2.8"/>',
  walk: '<circle cx="13.5" cy="4" r="2"/><path d="m5 13 2-4 5-1 4 5h4m-8-5-2 7 5 2 1 5m-6-7-2 4-4 2"/>',
  mouse: '<rect x="5.5" y="2" width="13" height="20" rx="6.5"/><path d="M12 2v7M6 10h12"/>',
  field: '<rect x="3" y="6" width="18" height="12" rx="1"/><path d="M12 6v12"/><circle cx="12" cy="12" r="2.500"/>',
  exterior: '<path d="M2 15c0 3 5 5 10 5s10-2 10-5M6 16l-4-1-1 4M5 12V6l7-3 7 3v6M5 7l7 3 7-3M12 10v5"/>',
  air: '<path d="M3 12l18-8-8 18-2-8z"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.500l1.600 2.600 3-.7.700 3 2.600 1.600-1.400 2.700 1.400 2.700-2.600 1.600-.7 3-3-.7L12 21.500l-1.600-2.600-3 .7-.7-3-2.600-1.600L5.500 12 4.100 9.300l2.600-1.600.7-3 3 .7z"/>',
}
function paintIcons(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-icon]').forEach(el => {
    if (el.querySelector(':scope > svg.i')) return
    el.insertAdjacentHTML('afterbegin', `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${icons[el.dataset.icon!] ?? ''}</svg>`)
  })
}
paintIcons()

const bowl = buildBowl()
const canvas = $<HTMLCanvasElement>('view')
const pointerLock = typeof canvas.requestPointerLock === 'function'
const viewNames = [...document.querySelectorAll<HTMLElement>('#cameras [data-view]')].map(b => b.dataset.view!)
const touch = matchMedia('(pointer: coarse)')

function middle<T>(items: T[]) { return items[Math.floor((items.length - 1) / 2)] }
let place = startingPlace(bowl)
let light = 0
let view: View = 'seat'
let lang: Lang = loadLang()
let viewer: Awaited<ReturnType<typeof createViewer>> | undefined
const t = () => dict(lang)
const english = () => lang === 'en'

// ---- hash
function parseHash(): {place: Place, light: number, view: View} | null {
  let parts: string[]
  try { parts = decodeURIComponent(location.hash.slice(1)).split('/') }
  catch { return null }
  if (!/^\d+$/.test(parts[1]) || !/^\d+$/.test(parts[2])) return null
  if (parts.length < 3) return null
  const found = findPlace(bowl, parts[0], +parts[1], +parts[2])
  if (!found) return null
  const l = parts[3] !== undefined && /^[012]$/.test(parts[3]) ? +parts[3] : 0
  const v = viewNames.includes(parts[parts.length - 1]) ? parts[parts.length - 1] as View : 'seat'
  return {place: found, light: l, view: v}
}
function hashFor() {
  return `#${place.section.code}/${place.row}/${place.number}/${light}${view === 'seat' ? '' : '/' + view}`
}
function writeHash() {
  const h = hashFor()
  if (location.hash !== h) history.replaceState(null, '', h)
}

// ---- notice
let noticeTimer = 0
function notice(text: string) {
  const el = $('notice')
  el.textContent = text
  el.hidden = false
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => { el.hidden = true }, 2800)
}

function viewLabels(): Record<View, string> {
  const s = t()
  return {
    seat: s.viewSeat, walk: s.viewWalk, field: s.viewField, air: s.viewAir, exterior: s.viewExterior, free: s.viewFree,
    prensa: english() ? 'Press booth' : 'Cabina de prensa', torre: english() ? 'North tower' : 'Torre Norte',
    palco: s.viewPalco, banda: s.viewBanda, bodegon: s.viewBodegon, banco: s.viewBanco, tunel: s.viewTunel,
  }
}

// ---- state application
function apply() {
  const s = t()
  viewer?.setState({place, light, view})
  writeHash()
  const section = place.section
  $('location-name').textContent = locationTitle(section, english())
  $('location-detail').textContent = placeLabel(place, english())
  if (view === 'field') {
    $('location-name').textContent = s.fieldTitle
    $('location-detail').textContent = s.fieldDetail
  }
  else if (view !== 'walk' && view !== 'seat') {
    $('location-name').textContent = viewLabels()[view]
    $('location-detail').textContent = view === 'exterior' ? s.orbitTip : site.name
  }
  if (view === 'walk') $('location-detail').textContent = s.walkPrefix + placeLabel(place, english())
  document.querySelectorAll<HTMLElement>('#daytime button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.time! === light)))
  document.querySelectorAll<HTMLElement>('#cameras button').forEach(b => b.classList.toggle('active', b.dataset.view === view))
  const walkable = view === 'free' || walking(view)
  $('walk').hidden = view !== 'seat' && view !== 'walk'
  $('walk').setAttribute('aria-pressed', String(view === 'walk'))
  $('walk-label').textContent = view === 'walk' ? s.mySeat : s.walk
  $('walk').title = view === 'walk' ? s.backToSeatTitle : s.walkTitle
  $('look').hidden = !walking(view) || !pointerLock || touch.matches
  $('pad').hidden = !walkable
  $('pad').classList.toggle('walk', walking(view))
  if (!walkable) clearMotion()
  document.title = `${$('location-name').textContent} · ${s.titleSuffix}`
}
function selectPlace(next: Place) {
  pauseMovement()
  place = next
  if (view !== 'seat') view = 'seat'
  apply()
  if (!map.open) return
  syncForm(next)
}

// ---- map dialog
const map = $<HTMLDialogElement>('map-dialog')
const sel = {
  stand: $<HTMLSelectElement>('stand'), level: $<HTMLSelectElement>('level'), sector: $<HTMLSelectElement>('sector'),
  row: $<HTMLSelectElement>('row'), seat: $<HTMLSelectElement>('seat'),
}
let draft: Section = place.section
function fill(select: HTMLSelectElement, items: [string, string][], value?: string) {
  select.innerHTML = items.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')
  if (value !== undefined && items.some(([v]) => v === value)) select.value = value
}
const sectionsOf = (stand: number, tier?: number) => bowl.sections.filter(s => s.stand === stand && (tier === undefined || s.tier === tier))
const levelName = (s: Section) => s.kind === 'accessible' ? t().accessibleLevel : tierName(s, english())
const levelKey = (s: Section) => s.kind === 'accessible' ? '9a' : String(s.tier)

function fillLevels(stand: number, value?: string) {
  const seen = new Map<string, string>()
  for (const s of sectionsOf(stand)) if (!seen.has(levelKey(s))) seen.set(levelKey(s), levelName(s))
  fill(sel.level, [...seen].sort(), value)
}
function fillSectors(stand: number, key: string, value?: string) {
  const list = sectionsOf(stand).filter(s => levelKey(s) === key)
  fill(sel.sector, list.map(s => [s.code, sectionName(s, english())]), value)
}
function fillRows(section: Section, value?: string) {
  const standing = section.kind === 'standing'
  const s = t()
  $('row-label').querySelector('span')!.textContent = standing ? s.zone : isBox(section) ? (english() ? 'Box' : 'Palco') : s.row
  $('seat-label').textContent = standing || section.kind === 'accessible' ? s.point : s.seat
  $('sector-label').hidden = false
  $('sector-text').textContent = isBox(section) ? (english() ? 'Side' : 'Lado') : s.sector
  fill(sel.row, section.rows.map(r => [String(r.index), standing ? s.zones[r.index - 1] : String(r.index)]), value)
}
function fillSeats(section: Section, rowIndex: number, value?: string) {
  const row = section.rows.find(r => r.index === rowIndex) ?? section.rows[0]
  fill(sel.seat, row.places.map(p => [String(p.number), String(p.number)]), value)
}
function currentDraftPlace(): Place | undefined {
  return findPlace(bowl, sel.sector.value, +sel.row.value, +sel.seat.value)
}
function updateInfo() {
  const p = currentDraftPlace()
  if (!p) return
  const s = t()
  const d = Math.hypot(p.x, p.z)
  const front = p.section.kind === 'standing' ? `${sectionName(p.section, english())} · ${s.standingTag}` : levelName(p.section)
  $('distances').innerHTML = `<span><b>${Math.round(d)} m</b> ${s.toCenter}</span><span>${front}</span>`
  // Capacity is the official figure for the whole stand level, not a count
  // of the reconstructed rows.
  const facts = sectionFacts(p.section, english())
  const where = p.section.kind === 'standing' ? sectionName(p.section, english()) : `${standNames(english())[p.section.stand]} ${tierName(p.section, english())}`
  $('facts').innerHTML = [
    facts.capacity ? `<span>${s.capacityPrefix} ${where}: <b>${facts.capacity}</b></span>` : '',
    `<span>${facts.kind}</span>`,
    facts.gates ? `<span>${s.gates} <b>${facts.gates}</b></span>` : '',
  ].join('')
  $('approx').textContent = [facts.detail, s.approx(capacitySource, totalLabel)].filter(Boolean).join(' ')
  const wrap = $('diagram')
  draft = p.section
  const hadFocus = wrap.contains(document.activeElement)
  wrap.innerHTML = stadiumMap(bowl, p.section, english(), p)
  if (hadFocus) wrap.querySelector<SVGPathElement>(`path[data-code="${p.section.code}"]`)?.focus({preventScroll:true})
}
function syncForm(p: Place) {
  const s = p.section
  fill(sel.stand, standNames(english()).map((n, i) => [String(i), n]), String(s.stand))
  fillLevels(s.stand, levelKey(s))
  fillSectors(s.stand, levelKey(s), s.code)
  fillRows(s, String(p.row))
  fillSeats(s, p.row, String(p.number))
  updateInfo()
}
function chooseSection(stand: number, code: string) {
  const s = bowl.sections.find(x => x.stand === stand && x.code === code) ?? bowl.sections.find(x => x.code === code)!
  const row = s.rows[Math.min(s.rows.length - 1, Math.floor(s.rows.length / 3))]
  syncForm(middle(row.places))
}
sel.stand.addEventListener('change', () => {
  const stand = +sel.stand.value
  fillLevels(stand)
  const key = sel.level.value
  fillSectors(stand, key)
  chooseSection(stand, middle([...sel.sector.options]).value)
})
sel.level.addEventListener('change', () => {
  const stand = +sel.stand.value
  fillSectors(stand, sel.level.value)
  chooseSection(stand, middle([...sel.sector.options]).value)
})
sel.sector.addEventListener('change', () => chooseSection(+sel.stand.value, sel.sector.value))
sel.row.addEventListener('change', () => {
  const s = draft
  fillSeats(s, +sel.row.value, sel.seat.value)
  updateInfo()
})
sel.seat.addEventListener('change', updateInfo)
$('diagram').addEventListener('click', e => {
  const button = (e.target as Element).closest<HTMLButtonElement>('button[data-place]')
  if (button) {
    sel.seat.value = button.dataset.place!
    updateInfo()
    $('diagram').querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus({preventScroll:true})
    return
  }
  const path = (e.target as Element).closest<SVGElement>('path[data-code]')
  if (!path) return
  const code = path.dataset.code!
  const s = bowl.sections.find(x => x.code === code)!
  chooseSection(s.stand, code)
})
$('diagram').addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return
  const path = (e.target as Element).closest<SVGElement>('path[data-code]')
  if (path) { e.preventDefault(); path.dispatchEvent(new MouseEvent('click', {bubbles: true})) }
})
function openMap() {
  pauseMovement()
  setMenu(false)
  if (!map.open) map.showModal()
  syncForm(place)
}
$('go').addEventListener('click', () => {
  const p = currentDraftPlace()
  if (p) { selectPlace(p); notice(locationTitle(p.section, english())) }
  map.close()
})
$('summary').addEventListener('click', openMap)
$('choose').addEventListener('click', openMap)

// ---- dialogs close
document.querySelectorAll<HTMLButtonElement>('dialog .close').forEach(b => b.addEventListener('click', () => b.closest('dialog')!.close()))
document.querySelectorAll<HTMLDialogElement>('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close() }))
const help = $<HTMLDialogElement>('help')
$('brand').addEventListener('click', () => help.showModal())
$('info').addEventListener('click', () => help.showModal())

// ---- daytime / views
document.querySelectorAll<HTMLElement>('#daytime button').forEach(b => b.addEventListener('click', () => {
  light = +b.dataset.time!
  apply()
}))
const cameras = $('cameras')
function setMenu(open: boolean) {
  if (open) pauseMovement()
  cameras.hidden = !open
  $('views').setAttribute('aria-expanded', String(open))
  if (open) setPartyMenu(false)
}
function setView(v: View) {
  const entering = v !== view
  const s = t()
  pauseMovement()
  view = v
  apply()
  if (entering && v === 'free') notice(touch.matches ? s.noticeFreeTouch : s.noticeFreeDesk)
  else if (entering && walking(v)) notice(touch.matches ? s.noticeWalkTouch :
    (pointerLock ? s.noticeWalkDeskLock : s.noticeWalkDeskDrag))
  setMenu(false)
}
$('walk').addEventListener('click', () => setView(view === 'walk' ? 'seat' : 'walk'))
// The welcome is a show, not a place: it stays out of the link and the
// history, and keeps running across views and times of day.
let party = false
function showParty() {
  const s = t()
  $('party').setAttribute('aria-pressed', String(party))
  $('party').title = party ? s.partyStop : s.partyTitle
  $('party').setAttribute('aria-label', s.party)
  $('party-label').textContent = s.party
  showParts()
}
// The main button always plays the full show ("hinchada"); the menu
// beside it switches single parts, and starts the show if it was off.
const parts: Parts = {...HINCHADA}
const partyMenu = $('party-parts')
function showParts() {
  const s = t()
  $('party-more').title = s.partyMore
  $('party-more').setAttribute('aria-label', s.partyMore)
  partyMenu.replaceChildren(...[null, ...PARTS].map(part => {
    const b = document.createElement('button')
    b.className = part ? '' : 'all'
    b.setAttribute('aria-pressed', String(part ? party && parts[part] : party && PARTS.every(p => parts[p])))
    const mark = document.createElement('span')
    mark.dataset.icon = 'check'
    b.append(part ? s.partyParts[part] : s.partyAll, mark)
    b.addEventListener('click', () => {
      if (!part) Object.assign(parts, HINCHADA)
      else if (party) parts[part] = !parts[part]
      else { for (const p of PARTS) parts[p] = p === part }
      viewer?.setCelebrationParts(parts)
      if (!party) toggleParty()
      else showParty()
    })
    return b
  }))
  paintIcons(partyMenu)
}
function setPartyMenu(open: boolean) {
  partyMenu.hidden = !open
  $('party-more').setAttribute('aria-expanded', String(open))
}
function toggleParty() {
  party = !party
  if (party && !PARTS.some(p => parts[p])) Object.assign(parts, HINCHADA)
  viewer?.setCelebrationParts(parts)
  viewer?.setCelebration(party)
  showParty()
}
$('party').addEventListener('click', () => {
  // The button itself is the preset.
  if (!party) Object.assign(parts, HINCHADA)
  toggleParty()
})
$('party-more').addEventListener('click', () => {
  const open = partyMenu.hidden === true
  setMenu(false)
  setPartyMenu(open)
})
$('look').addEventListener('click', mouseLook)
function mouseLook() {
  if (document.pointerLockElement === canvas) document.exitPointerLock()
  else if (walking(view) && pointerLock) {
    void canvas.requestPointerLock()?.catch(() => notice(t().noticeDragToLook))
  }
}
document.addEventListener('pointerlockchange', () => {
  const active = document.pointerLockElement === canvas
  $('reticle').hidden = !active
  $('look').setAttribute('aria-pressed', String(active))
  if (active) notice(t().noticePointerLock)
  else clearMotion()
})
$('views').addEventListener('click', () => setMenu(cameras.hidden === true))
document.querySelectorAll<HTMLElement>('#cameras button').forEach(b => b.addEventListener('click', () => setView(b.dataset.view as View)))
document.addEventListener('pointerdown', e => {
  if (!(e.target as Element).closest('#actions')) { setMenu(false); setPartyMenu(false) }
})

// ---- first-person movement and free flight
const held = new Set<string>()
const padHeld = new Set<string>()
const stick = $('stick')
const knob = $('knob')
let thumb: number | null = null
let analog = {forward: 0, right: 0, run: false}
function steer(e: PointerEvent) {
  if (e.pointerId !== thumb) return
  const box = stick.getBoundingClientRect()
  const x = e.clientX - box.left - box.width / 2
  const y = e.clientY - box.top - box.height / 2
  const radius = box.width * .32
  const length = Math.hypot(x, y)
  const travel = Math.min(1, length / radius)
  const strength = Math.max(0, (travel - .13) / .87) / Math.max(1, length)
  const offset = radius * travel / Math.max(1, length)
  analog = {forward: -y * strength, right: x * strength, run: length > radius * 1.22}
  knob.style.transform = `translate(${x * offset}px, ${y * offset}px)`
  stick.classList.toggle('running', analog.run && walking(view))
  pushMotion()
}
function releaseStick() {
  thumb = null
  analog = {forward: 0, right: 0, run: false}
  knob.style.transform = ''
  stick.classList.remove('held', 'running')
}
stick.addEventListener('pointerdown', e => {
  if (thumb !== null || e.button !== 0) return
  e.preventDefault()
  thumb = e.pointerId
  stick.setPointerCapture(thumb)
  stick.classList.add('held')
  steer(e)
})
stick.addEventListener('pointermove', steer)
stick.addEventListener('contextmenu', e => e.preventDefault())
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
  stick.addEventListener(type, e => {
    if (e.pointerId !== thumb) return
    releaseStick()
    pushMotion()
  })
}
function pushMotion() {
  const all = new Set([...held, ...padHeld])
  const axis = (a: string, b: string) => (all.has(a) ? 1 : 0) - (all.has(b) ? 1 : 0)
  const ground = walking(view)
  const descend = all.has('down') || (!ground && all.has('shift'))
  viewer?.setMotion({
    forward: analog.forward || axis('forward', 'back'), right: analog.right || axis('right', 'left'),
    up: ground ? 0 : (all.has('up') ? 1 : 0) - (descend ? 1 : 0), run: ground && (analog.run || all.has('shift')),
  })
}
function clearMotion() {
  if (!held.size && !padHeld.size && thumb === null) return
  releaseStick()
  held.clear(); padHeld.clear(); pushMotion()
}
function pauseMovement() {
  clearMotion()
  if (document.pointerLockElement === canvas) document.exitPointerLock()
}
const moveKeys: Record<string, string> = {
  w: 'forward', arrowup: 'forward', s: 'back', arrowdown: 'back', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right',
  e: 'up', ' ': 'up', q: 'down', shift: 'shift',
}
document.querySelectorAll<HTMLElement>('#pad button').forEach(b => {
  const dir = b.dataset.move!
  const on = (e: Event) => { e.preventDefault(); padHeld.add(dir); pushMotion() }
  const off = () => { if (padHeld.delete(dir)) pushMotion() }
  b.addEventListener('pointerdown', on)
  for (const t of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(t, off)
  b.addEventListener('contextmenu', e => e.preventDefault())
})
window.addEventListener('blur', pauseMovement)
window.addEventListener('resize', clearMotion)
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseMovement() })
window.addEventListener('keyup', e => {
  const m = moveKeys[e.key.toLowerCase()]
  if (m && held.delete(m)) pushMotion()
})

// ---- zoom / reset
$('in').addEventListener('click', () => viewer?.zoom(1.25))
$('out').addEventListener('click', () => viewer?.zoom(0.8))
$('reset').addEventListener('click', () => viewer?.centerView())

// ---- downloads / share / fullscreen / hide
function downloadFile(blob: Blob, filename: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
const download = $<HTMLButtonElement>('download')
download.addEventListener('click', async () => {
  if (!viewer || download.disabled) return
  download.disabled = true
  download.setAttribute('aria-busy', 'true')
  notice(t().noticeModelPrep)
  try {
    const blob = await viewer.exportModel()
    downloadFile(blob, site.file)
    notice(t().noticeModelDone((blob.size / 1e6).toFixed(1)))
  } catch (error) {
    console.error(error)
    notice(t().noticeModelFail)
  } finally {
    download.disabled = false
    download.removeAttribute('aria-busy')
  }
})
async function capture() {
  if (!viewer) return
  try {
    const blob = await viewer.capture()
    downloadFile(blob, `${site.id}-${place.section.code}-f${place.row}-b${place.number}.png`)
    notice(t().noticePhotoSaved)
  } catch { notice(t().noticePhotoFail) }
}
$('capture').addEventListener('click', capture)
const shareDialog = $<HTMLDialogElement>('share-dialog')
const link = $<HTMLInputElement>('link')
$('share').addEventListener('click', async () => {
  link.value = location.href
  if (navigator.share && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({title: document.title, url: location.href}); return } catch { /* cancelled */ }
  }
  shareDialog.showModal()
  link.select()
})
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(link.value); notice(t().noticeCopied) }
  catch { link.select(); document.execCommand('copy'); notice(t().noticeCopied) }
  shareDialog.close()
})
function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen?.().catch(() => notice(t().noticeNoFullscreen))
}
$('expand').addEventListener('click', fullscreen)
function setClean(clean: boolean) {
  clearMotion()
  $('app').classList.toggle('clean', clean)
  $('reveal').hidden = !clean
  if (clean) notice(t().noticeClean)
}
$('reveal').addEventListener('click', () => setClean(false))

// ---- keyboard
window.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const t = e.target as HTMLElement
  if (document.querySelector('dialog[open]') || /^(SELECT|INPUT|TEXTAREA)$/.test(t.tagName)) return
  if (view === 'seat' && /^[wasd]$/i.test(e.key) && !e.repeat) setView('walk')
  if (view === 'free' || walking(view)) {
    const m = moveKeys[e.key.toLowerCase()]
    if (m && (view === 'free' || (m !== 'up' && m !== 'down'))) {
      if (!e.repeat) {
        setMenu(false)
        if (e.shiftKey) held.add('shift')
        held.add(m)
        pushMotion()
      }
      e.preventDefault()
      return
    }
  }
  const step = 28
  switch (e.key) {
    case 'ArrowLeft': viewer?.turn(step, 0); break
    case 'ArrowRight': viewer?.turn(-step, 0); break
    case 'ArrowUp': viewer?.turn(0, step); break
    case 'ArrowDown': viewer?.turn(0, -step); break
    case '+': case '=': viewer?.zoom(1.2); break
    case '-': case '_': viewer?.zoom(1 / 1.2); break
    case '0': viewer?.centerView(); break
    case 'l': case 'L': if (!e.repeat) mouseLook(); break
    case 'Escape': setMenu(false); setPartyMenu(false); pauseMovement(); break
    case 'm': case 'M': openMap(); break
    case 'v': case 'V': setMenu(cameras.hidden === true); break
    case 'h': case 'H': setClean(!$('app').classList.contains('clean')); break
    case 'f': case 'F': fullscreen(); break
    case 'r': case 'R': if (!e.repeat) toggleParty(); break
    default: return
  }
  e.preventDefault()
})

window.addEventListener('hashchange', () => {
  if (location.hash === hashFor()) return
  const parsed = parseHash()
  if (!parsed) { invalidLocation(); return }
  pauseMovement()
  place = parsed.place; light = parsed.light; view = parsed.view
  apply()
})

// ---- graphics options
const presets: Record<string, Graphics> = {
  high: {resolution: 1, occlusion: true, shadows: true, bloom: true, grass: true, aircraft: true, signs: true, seatDetail: true},
  medium: {resolution: 1, occlusion: false, shadows: true, bloom: true, grass: true, aircraft: true, signs: true, seatDetail: false},
  low: {resolution: .75, occlusion: false, shadows: false, bloom: false, grass: false, aircraft: true, signs: true, seatDetail: false},
}
const GRAPHICS_KEY = site.id + '.graphics'
const settings = $<HTMLDialogElement>('settings')
const gQuality = $<HTMLSelectElement>('g-quality')
const gResolution = $<HTMLSelectElement>('g-resolution')
const gChecks: Record<Exclude<keyof Graphics, 'resolution'>, HTMLInputElement> = {
  occlusion: $('g-occlusion'), shadows: $('g-shadows'), bloom: $('g-bloom'),
  grass: $('g-grass'), aircraft: $('g-aircraft'), signs: $('g-signs'),
  seatDetail: $('g-seats'),
}
let graphics: Graphics = {...presets.high}
let graphicsQuality = 'high'
const sameGraphics = (a: Graphics, b: Graphics) => (Object.keys(a) as (keyof Graphics)[]).every(k => a[k] === b[k])
function detectQuality(g: Graphics) {
  return Object.keys(presets).find(k => sameGraphics(presets[k], g)) ?? 'custom'
}
function loadGraphics(lite: boolean) {
  const fallback = presets[lite ? 'low' : 'high']
  try {
    const saved = JSON.parse(localStorage.getItem(GRAPHICS_KEY) ?? 'null')
    if (saved && typeof saved === 'object') {
      const merged = {...fallback} as Record<string, unknown>
      for (const k of Object.keys(fallback) as (keyof Graphics)[]) {
        if (typeof saved[k] === typeof fallback[k]) merged[k] = saved[k]
      }
      // Before this option existed, only the high preset enabled occlusion.
      if (typeof saved.seatDetail !== 'boolean') merged.seatDetail = merged.occlusion
      if ([.5, .75, 1].includes(merged.resolution as number)) return merged as unknown as Graphics
    }
  } catch { /* corrupt or blocked storage: use the default */ }
  return {...fallback}
}
function syncGraphics() {
  gQuality.value = graphicsQuality
  gResolution.value = String(graphics.resolution)
  for (const k of Object.keys(gChecks) as (keyof typeof gChecks)[]) gChecks[k].checked = graphics[k]
}
function commitGraphics(persist: boolean) {
  syncGraphics()
  viewer?.setGraphics(graphics)
  if (!persist) return
  try { localStorage.setItem(GRAPHICS_KEY, JSON.stringify(graphics)) } catch { /* private mode */ }
}
gQuality.addEventListener('change', () => {
  graphicsQuality = gQuality.value
  if (presets[graphicsQuality]) graphics = {...presets[graphicsQuality]}
  commitGraphics(true)
})
gResolution.addEventListener('change', () => {
  graphics = {...graphics, resolution: +gResolution.value}
  graphicsQuality = detectQuality(graphics)
  commitGraphics(true)
})
for (const k of Object.keys(gChecks) as (keyof typeof gChecks)[]) {
  gChecks[k].addEventListener('change', () => {
    graphics = {...graphics, [k]: gChecks[k].checked}
    graphicsQuality = 'custom'
    commitGraphics(true)
  })
}
$('g-reset').addEventListener('click', () => {
  try { localStorage.removeItem(GRAPHICS_KEY) } catch { /* ignore */ }
  graphics = {...presets[viewer?.lite ? 'low' : 'high']}
  graphicsQuality = detectQuality(graphics)
  commitGraphics(false)
})
$('graphics').addEventListener('click', () => { syncGraphics(); settings.showModal() })

// ---- hover tag (desktop mouse only; the viewer decides when to show it)
const tag = document.createElement('div')
tag.id = 'seat-tag'
tag.hidden = true
tag.innerHTML = '<b></b><span></span><small>Click para ver desde acá</small>'
$('app').append(tag)
const tagParts = {title: tag.querySelector('b')!, detail: tag.querySelector('span')!, hint: tag.querySelector('small')!}
function showTag(t: {title: string, detail: string, selectable: boolean, x: number, y: number} | null) {
  if (!t) { tag.hidden = true; return }
  tagParts.title.textContent = t.title
  tagParts.detail.textContent = t.detail
  tagParts.hint.hidden = !t.selectable
  tag.hidden = false
  const gap = 16, bounds = $('app').getBoundingClientRect()
  const w = tag.offsetWidth, h = tag.offsetHeight
  let x = t.x - bounds.left + gap, y = t.y - bounds.top + gap
  if (x + w > bounds.width - 8) x = t.x - bounds.left - gap - w
  if (y + h > bounds.height - 8) y = t.y - bounds.top - gap - h
  tag.style.transform = `translate(${Math.max(8, x)}px,${Math.max(8, y)}px)`
}
// A modal opening under a still cursor would leave the tag behind.
document.querySelectorAll('dialog').forEach(d => new MutationObserver(() => {
  if (d.open) { pauseMovement(); setMenu(false); showTag(null) }
}).observe(d, {attributes: true, attributeFilter: ['open']}))

// ---- language switcher (ES / EN)
function applyLang() {
  const s = t()
  document.documentElement.lang = s.htmlLang
  const setTip = (id: string, label: string, title = label) => {
    const el = $(id)
    el.setAttribute('aria-label', label)
    el.title = title
  }
  $('brand').querySelector('small')!.innerHTML = s.brandSub
  setTip('brand', s.brandLabel, s.brandTitle)
  $('daytime').setAttribute('aria-label', s.lighting)
  const dayLabels = [s.day, s.sunset, s.night]
  document.querySelectorAll<HTMLElement>('#daytime button').forEach((b, i) => {
    b.setAttribute('aria-label', dayLabels[i])
    b.title = dayLabels[i]
    b.querySelector('span:last-child')!.textContent = dayLabels[i]
  })
  $('download-label').textContent = s.download
  setTip('download', s.downloadLabel, s.downloadTitle)
  setTip('lang', s.langLabel, s.langTitle)
  document.querySelectorAll<HTMLElement>('#lang span[data-l]').forEach(el => el.classList.toggle('on', el.dataset.l === lang))
  setTip('capture', s.capture)
  setTip('share', s.share)
  setTip('graphics', s.graphics)
  setTip('expand', s.expand)
  setTip('mini', s.miniLabel, s.miniTitle)
  setTip('look', s.lookLabel, s.lookTitle)
  setTip('reset', s.resetLabel, s.resetTitle)
  setTip('in', s.zoomIn, s.zoomInTitle)
  setTip('out', s.zoomOut, s.zoomOutTitle)
  $('summary').title = s.summaryTitle
  $('choose').querySelector('span:last-child')!.textContent = s.choose
  $('views-label').textContent = s.views
  showParty()
  setTip('info', s.info)
  setTip('reveal', s.reveal)
  setTip('author-x', s.authorTitle)

  const cameraLabels = viewLabels()
  document.querySelectorAll<HTMLElement>('#cameras button').forEach(b => {
    const label = cameraLabels[b.dataset.view as View]
    if (!label) return
    const textNode = [...b.childNodes].find(n => n.nodeType === Node.TEXT_NODE)
    if (textNode) textNode.textContent = label
  })

  document.querySelectorAll<HTMLElement>('dialog .close').forEach(b => b.setAttribute('aria-label', s.close))
  $('map-title').textContent = s.mapTitle
  $('stand-label').textContent = s.stand
  $('level-label').textContent = s.level
  $('sector-text').textContent = s.sector
  $('go-label').textContent = s.go
  $('help-title').textContent = s.helpTitle
  document.querySelectorAll<HTMLElement>('#help li').forEach((li, i) => {
    const text = s.helpItems[i]
    if (!text) return
    const textNode = [...li.childNodes].find(n => n.nodeType === Node.TEXT_NODE)
    if (textNode) textNode.textContent = text
  })
  $('help-note').textContent = s.helpNote
  $('credits-summary').textContent = s.creditsSummary
  document.querySelectorAll<HTMLElement>('[data-es][data-en]').forEach(el => {
    el.textContent = el.dataset[lang]!
  })
  $('settings-title').textContent = s.settingsTitle
  $('g-quality-label').textContent = s.quality
  const qOpts = [s.qLow, s.qMedium, s.qHigh, s.qCustom]
  ;[...gQuality.options].forEach((o, i) => { o.textContent = qOpts[i] })
  $('g-resolution-label').textContent = s.resolution
  $('g-occlusion-label').textContent = s.occlusion
  $('g-shadows-label').textContent = s.shadows
  $('g-bloom-label').textContent = s.bloom
  $('g-bloom-note').textContent = s.bloomNote
  $('g-grass-label').textContent = s.grass
  $('g-seats-label').textContent = s.seatDetail
  $('g-seats-note').textContent = s.seatDetailNote
  $('g-aircraft-label').textContent = s.aircraft
  $('g-signs-label').textContent = s.signs
  $('g-reset').textContent = s.resetSettings
  $('share-title').textContent = s.shareTitle
  $('link').setAttribute('aria-label', s.shareInput)
  $('copy-label').textContent = s.copyLink
  tagParts.hint.textContent = s.tagHint
  $('boot').querySelector('span')!.textContent = s.bootLoading
  if (map.open) syncForm(currentDraftPlace() ?? place)
  apply()
}
$('lang').addEventListener('click', () => {
  lang = lang === 'es' ? 'en' : 'es'
  saveLang(lang)
  applyLang()
})

function invalidLocation() {
  notice(english() ? 'Unknown location. Pick a spot on the map.' : 'No encontramos esa ubicación. Elegí un lugar en el plano.')
}

// ---- boot
const initial = parseHash()
const invalidLink = !!location.hash && !initial
if (initial) { place = initial.place; light = initial.light; view = initial.view }
applyLang()
createViewer(canvas, bowl, selectPlace, createMinimap($('mini'))).then(v => {
  viewer = v
  v.setHoverHandler(showTag)
  v.setViewHandler(setView)
  graphics = loadGraphics(v.lite)
  graphicsQuality = detectQuality(graphics)
  commitGraphics(false)
  apply()
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $('boot').classList.add('done')
    if (invalidLink) invalidLocation()
  }))
  ;(window as unknown as {__ready: boolean}).__ready = true
}).catch(err => {
  console.error(err)
  $('boot').querySelector('span')!.textContent = t().bootError
})
paintIcons(document)
