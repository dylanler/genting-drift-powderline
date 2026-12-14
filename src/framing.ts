import { clamp } from './math.ts'
import type { Lines } from './lines.ts'

// Keep the camera elevated through the exit even if the line was collected
// at the first timing strip and the HUD has already advanced to the next bend.
export function lineView(lines: Lines, distance: number) {
  const previous = lines.gates[lines.index - 1]
  const ahead = lines.next ? lines.next.at - distance : Infinity
  const behind = previous ? distance - previous.at : Infinity
  const entry = clamp((76 - ahead) / 50)
  const exit = clamp((42 - behind) / 38)
  const amount = Math.max(entry, exit)
  return amount * amount * (3 - 2 * amount)
}

// tools/scenery.py paints the spire at 21 degrees, 556 pixels above the
// equator. Invert the panorama's portrait compression at this longitude.
const longitude = (21 * Math.PI) / 180
const elevation = 0.056 + 556 / (2048 * 0.767)

export function fieldOfView(speed: number, aspect: number) {
  const portrait = clamp((1.15 - aspect) * 2)
  return 49.5 + 11 * portrait + 10 * clamp(speed / 57) ** 1.5
}

export function frameSky(aspect: number, fov: number, height: number, yaw: number, pitch: number) {
  const compress = Math.max(0, 1 - aspect) * 1.17
  let azimuth = longitude
  for (let i = 0; i < 3; i++) {
    azimuth -= (azimuth + Math.sin(azimuth) * compress - longitude) / (1 + Math.cos(azimuth) * compress)
  }
  const half = Math.tan((fov * Math.PI) / 360)
  const limit = Math.atan(0.77 * aspect * half)
  const delta = clamp(yaw + azimuth, -limit, limit)
  // Reserve a gutter below both HUD bars including the small camera roll.
  const margin = clamp(90 / height, 0.14, 0.265)
  const top = Math.atan(Math.cos(delta) * Math.tan(pitch + Math.atan((1 - 2 * margin) * half)))
  const altitude = Math.min(elevation, top)
  const depth = Math.cos(delta) * Math.cos(pitch) + Math.tan(altitude) * Math.sin(pitch)
  return {
    yaw: delta - azimuth,
    verticalScale: (elevation - 0.056) / (altitude - 0.056),
    spireX: 0.5 + Math.sin(delta) / (2 * depth * aspect * half),
  }
}
