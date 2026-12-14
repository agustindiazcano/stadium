// LED boards change message on a fixed cycle: a short eased slide, then a
// hold. Only the slide needs continuous frames, so the viewer can sleep
// through the hold and the boards cost nothing while static.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches

// User graphics option: when off, every board holds its first message.
let animated = true
export function setSignsAnimated(on: boolean) {
  animated = on
}

export function signCycle(period = 7, slide = .9) {
  const ease = (x: number) => x * x * (3 - 2 * x)
  return {
    // Position in messages: whole numbers while holding.
    offset(seconds: number) {
      if (still || !animated) return 0
      const k = Math.floor(seconds / period)
      return k + ease(Math.min(1, (seconds - k * period) / slide))
    },
    moving(seconds: number) {
      return !still && animated && seconds % period < slide
    },
    // Seconds until the next slide starts (0 while one is running).
    wait(seconds: number) {
      if (still || !animated) return 3600
      const t = seconds % period
      return t < slide ? 0 : period - t
    },
  }
}
