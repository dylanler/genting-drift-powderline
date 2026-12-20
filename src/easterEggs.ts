export interface GentingEgg {
  id: string
  title: string
  hint: string
  banner: string
  sub: string
}

export const GENTING_EGGS: GentingEgg[] = [
  {
    id: 'lampu-tinggi',
    title: 'Lampu Tinggi Awana',
    hint: 'Flash high beams (F) while passing beneath the Awana SkyWay gondola crossing.',
    banner: 'LAMPU TINGGI AWANA!',
    sub: 'SkyWay gondola riders waving from above · +750 PTS',
  },
  {
    id: 'chin-swee-mist',
    title: 'Penunggu Chin Swee',
    hint: 'Climb to Chin Swee (1,528 m) or sound your horn (G) in Chin Swee Crimson Dusk.',
    banner: 'CHIN SWEE SANCTUARY!',
    sub: 'Temple lanterns glowing through Pahang mountain cloud · +750 PTS',
  },
  {
    id: 'raja-selekoh',
    title: 'Raja Selekoh B66',
    hint: 'Hold a 3× Raise Luar streak or clear 5 drift gates in manual mode.',
    banner: 'RAJA SELEKOH B66!',
    sub: 'Undisputed Genting midnight touge sovereign · +1,000 PTS',
  },
  {
    id: 'guardrail-kiss',
    title: 'Sapu Guardrail',
    hint: 'Skim the mountain guardrail and pull off a clean Close Call save.',
    banner: 'SAPU GUARDRAIL!',
    sub: 'Centimetres from the misty abyss · +750 PTS',
  },
  {
    id: 'r3-lagenda',
    title: 'Lagenda Proton R3 WNA 130',
    hint: 'Hit 180 KM/H with R3 Overdrive (Shift), reach SkyAvenue, or type R-3-G-T.',
    banner: 'PROTON R3 WNA 130!',
    sub: 'Born on the B66 mountain pass · +1,000 PTS',
  },
]

const STORAGE_KEY = 'genting_drift_eggs_v1'
const found = new Set<string>()
const listeners = new Set<() => void>()

try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
  if (Array.isArray(saved)) {
    for (const id of saved) if (typeof id === 'string') found.add(id)
  }
} catch {}

export function getEggCount() {
  return found.size
}
export function isEggFound(id: string) {
  return found.has(id)
}
export function onEggChange(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

let codeBuf = ''
export function bindGentingCode(onUnlock: (id: string) => void) {
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return
    if (e.key.length === 1) {
      codeBuf = (codeBuf + e.key.toUpperCase()).slice(-7)
      if (codeBuf.endsWith('R3GT') || codeBuf.endsWith('GENTING')) onUnlock('r3-lagenda')
    }
  })
}

export function unlockGentingEgg(
  id: string,
  onReward: (title: string, sub: string, bonus: number) => void,
) {
  if (found.has(id)) return false
  const def = GENTING_EGGS.find((e) => e.id === id)
  if (!def) return false
  found.add(id)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...found]))
  } catch {}
  onReward(def.banner, def.sub, id === 'raja-selekoh' || id === 'r3-lagenda' ? 1000 : 750)
  for (const fn of listeners) fn()
  return true
}
