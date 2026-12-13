import * as T from 'three'
export const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const ease = (a: number, b: number, rate: number, dt: number) =>
  T.MathUtils.lerp(a, b, 1 - Math.exp(-rate * dt))
