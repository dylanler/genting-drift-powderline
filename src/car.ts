import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeParts, basic, box, glow, mesh, rod, tex, vec } from './mesh'
import { Drive } from './route'

type Point = [number, number, number]
const black = basic(0x070c15)
const tyre = new T.MeshStandardMaterial({ color: 0x161822, roughness: 0.79 })
const carbon = basic(0x172335)
const steel = new T.MeshStandardMaterial({
  color: 0x9baaba,
  metalness: 0.52,
  roughness: 0.34,
  side: T.DoubleSide,
})
const chrome = basic(0xc5ebff)
const tint = new T.MeshPhysicalMaterial({
  color: 0x550314, emissive: 0x41000b, roughness: 0.23, clearcoat: 1, clearcoatRoughness: 0.11,
  side: T.DoubleSide,
})
const led = basic(0xff1527, 3)
const ice = basic(0xb5f6ff, 3.5)
const teal = basic(0x07ffe5, 3)
const amber = basic(0xffaa31, 4.5)
const pearl = new T.MeshPhysicalMaterial({
  color: 0xe2edff,
  metalness: 0.42,
  roughness: 0.262,
  clearcoat: 1,
  clearcoatRoughness: 0.095,
  side: T.DoubleSide,
})
// The close LED strips are smaller than a probe texel. Integrate their bounce
// in body space so the glow stays on the sill even during suspension travel.
pearl.onBeforeCompile = (shader) => {
  shader.vertexShader = 'varying vec3 panelPos;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\n panelPos=position;',
  )
  shader.fragmentShader = 'varying vec3 panelPos;\n' + shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `
      vec3 p=panelPos;
      float sill=exp(-8.*abs(p.y-.105))*smoothstep(.55,1.,abs(p.x))*(1.-smoothstep(.62,1.36,abs(p.z)));
      float brake=length((vec3(abs(p.x),p.yz)-vec3(.71,.765,2.04))*vec3(4.,12.,6.));
      outgoingLight*=.45+.55*smoothstep(.17,.77,p.y);
      outgoingLight+=vec3(.004,.5,.63)*sill+vec3(.53,.003,.022)*exp(-brake);
      #include <opaque_fragment>
    `,
  )
}
const glass = new T.MeshPhysicalMaterial({
  color: 0x081a31, metalness: 0.26, roughness: 0.115,
  clearcoat: 1, clearcoatRoughness: 0.075, side: T.DoubleSide,
})
const trim = new T.MeshStandardMaterial({
  color: 0x273040, metalness: 0.64, roughness: 0.36, side: T.DoubleSide,
})

function panel(g: T.Object3D, m: T.Material, rows: Point[][]) {
  const geo = new T.BufferGeometry()
  const verts: number[] = [],
    idx: number[] = []
  const w = rows[0].length
  rows.forEach((row, j) =>
    row.forEach((p, i) => {
      verts.push(...p)
      const k = j * w + i
      if (j && i) idx.push(k - w - 1, k - w, k, k, k - 1, k - w - 1)
    }),
  )
  geo.setIndex(idx)
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  geo.computeVertexNormals()
  return mesh(g, geo, m)
}
function rounded(
  g: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r: number,
) {
  return mesh(g, new RoundedBoxGeometry(w, h, d, r > 0.08 ? 5 : 2, r), m, x, y, z)
}
function line(g: T.Object3D, m: T.Material, pts: Point[], width = 0.008) {
  const curve = new T.CatmullRomCurve3(pts.map((t) => vec(...t)))
  return mesh(g, new T.TubeGeometry(curve, pts.length * 3, width, 5, false), m)
}
function decal(
  g: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  paint: (p: CanvasRenderingContext2D) => void,
) {
  const map = tex(512, 128, paint)
  return mesh(
    g,
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.04 }),
    x,
    y,
    z,
  )
}
export function buildCar() {
  const group = new T.Group(),
    shell = new T.Group()
  group.add(shell)
  const spoke = trim.clone()
  spoke.transparent = true
  // A shutter-averaged spoke ring suppresses the wagon-wheel effect at speed.
  const motion = new T.MeshBasicMaterial({
    color: 0x50647c, transparent: true, opacity: 0, depthWrite: false,
  })
  const wheels: T.Group[] = [],
    halos: T.Sprite[] = []
  // Densely sample a longitudinal spline. The sill terminates on the same
  // ellipse as the arch moulding instead of bridging across the wheel well.
  const profile = new T.CatmullRomCurve3([
    vec(.74, .67, -2.13), vec(.86, .735, -2.04), vec(.91, .81, -1.78),
    vec(.936, .85, -1.35), vec(.92, .87, -.91), vec(.905, .88, -.5),
    vec(.917, .93, .45), vec(.947, .966, .839), vec(.966, .99, 1.36),
    vec(.944, .98, 1.69), vec(.874, .956, 1.94), vec(.69, .94, 2.028),
    vec(.38, .92, 2.065), vec(0, .92, 2.075),
  ])
  const sections = profile.getPoints(156)
  for (const s of [-1, 1]) {
    const body: Point[][] = []
    for (const { z, x: w, y: h } of sections) {
      const dist = Math.min(Math.abs(z - 1.32), Math.abs(z + 1.31))
      const opening = .343 + Math.sqrt(Math.max(0, .407 ** 2 - dist ** 2))
      const y = dist < .407 ? opening : .188
      const x = w * s
      body.push([
        [0, h + .015, z], [x * .57, h + .009, z], [x * .81, h - .001, z],
        [x * .91, h - .013, z], [x * .969, h - .031, z], [x * .992, h - .052, z],
        [x, h - .075, z], [x * 1.002, Math.max(h - .102, y + .008), z],
        [x * .997, Math.max(h - .131, y + .005), z],
        [x * .995, Math.max(h - .16, y + .003), z],
        [x * .988, (y + h - .12) * .5, z],
        [x * .977, y, z], [x * .91, y - .016, z],
      ])
    }
    panel(shell, pearl, body)
  }
  rounded(shell, black, 0, 0.365, 0, 1.595, 0.55, 3.94, 0.18)
  rounded(shell, pearl, 0, 0.445, 1.922, 1.836, 0.505, 0.344, 0.144)
  rounded(shell, pearl, 0, 0.45, -1.93, 1.783, 0.48, 0.414, 0.12)
  // Roof, windscreen, rear hatch glass
  const roof: Point[][] = []
  for (const [z, w, h] of [
    [-0.92, 0.826, 0.878],
    [-0.19, 0.694, 1.379],
    [0.006, 0.698, 1.425],
    [0.54, 0.694, 1.443],
    [1.03, 0.687, 1.402],
    [1.27, 0.71, 1.351],
    [1.81, 0.81, 0.975],
  ]) {
    roof.push([
      [-w, h - 0.046, z],
      [-w * 0.84, h - 0.011, z],
      [0, h + 0.002, z],
      [w * 0.84, h - 0.011, z],
      [w, h - 0.046, z],
    ])
  }
  panel(shell, glass, roof.slice(0, 3))
  panel(shell, pearl, roof.slice(2, 6))
  panel(shell, glass, roof.slice(5))
  for (const s of [-1, 1]) {
    const window: Point[][] = [
      [
        [0.851 * s, 0.864, -0.94],
        [0.852 * s, 0.876, -0.91],
      ],
      [
        [0.874 * s, 0.872, -0.35],
        [0.763 * s, 1.273, -0.32],
      ],
      [
        [0.882 * s, 0.886, 0.025],
        [0.696 * s, 1.395, 0.034],
      ],
      [
        [0.888 * s, 0.906, 0.59],
        [0.692 * s, 1.388, 0.59],
      ],
      [
        [0.877 * s, 0.94, 1.15],
        [0.695 * s, 1.32, 1.206],
      ],
      [
        [0.854 * s, 0.961, 1.63],
        [0.8 * s, 1.009, 1.635],
      ],
    ]
    panel(shell, glass, window)
    line(
      shell,
      black,
      window.map((r) => r[0]),
      0.024,
    )
    line(
      shell,
      pearl,
      window.map((r) => r[1]),
      0.035,
    )
    line(
      shell,
      black,
      [
        [s * 0.892, 0.92, 0.43],
        [s * 0.703, 1.392, 0.43],
      ],
      0.047,
    )
    panel(shell, pearl, [
      [
        [s * 0.911, 0.923, 1.05],
        [s * 0.725, 1.33, 1.101],
        [s * 0.68, 1.353, 1.218],
      ],
      [
        [s * 0.913, 0.925, 1.532],
        [s * 0.817, 1.105, 1.56],
        [s * 0.765, 1.193, 1.557],
      ],
      [
        [s * 0.846, 0.948, 1.815],
        [s * 0.83, 0.98, 1.796],
        [s * 0.79, 0.995, 1.804],
      ],
    ])
    line(
      shell,
      pearl,
      [
        [s * 0.695, 1.34, 1.21],
        [s * 0.784, 1.097, 1.63],
        [s * 0.817, 0.974, 1.801],
      ],
      0.041,
    )
    line(
      shell,
      trim,
      [
        [s * 0.896, 0.229, -0.79],
        [s * 0.936, 0.736, -0.803],
        [s * 0.908, 0.845, -0.792],
      ],
      0.005,
    )
    line(
      shell,
      trim,
      [
        [s * 0.891, 0.213, 0.527],
        [s * 0.917, 0.56, 0.555],
        [s * 0.928, 0.86, 0.53],
      ],
      0.006,
    )
    rounded(shell, trim, s * 0.927, 0.825, 0.286, 0.043, 0.048, 0.202, 0.022)
    rounded(shell, pearl, s * 0.943, 0.835, 0.28, 0.042, 0.032, 0.174, 0.014)
    rounded(shell, trim, s * 0.923, 0.155, 0, 0.135, 0.115, 1.96, 0.024)
    rounded(shell, pearl, s * 0.906, 0.223, 0, 0.111, 0.095, 1.875, 0.027)
    box(shell, teal, s * 0.94, 0.108, 0, 0.032, 0.011, 1.88)
    rod(shell, trim, vec(s * 0.856, 0.925, -0.68), vec(s * 1.019, 1.002, -0.645), 0.045)
    rounded(shell, pearl, s * 1.016, 1.012, -0.658, 0.224, 0.141, 0.164, 0.066)
    rounded(shell, black, s * 1.021, 1.017, -0.577, 0.213, 0.119, 0.038, 0.018)
    rounded(shell, glass, s * 1.024, 1.019, -0.555, 0.18, 0.095, 0.023, 0.011)
    decal(shell, s * 0.951, 0.277, 0, 1.54, 0.111, (p) => {
      p.fillStyle = '#06172b'
      p.fillRect(0, 0, 512, 128)
      for (let i = 0; i < 16; i++) {
        const x = i * 32 + 16
        p.fillStyle = i % 2 ? '#1feccf' : '#ff1269'
        p.beginPath()
        for (let k = 0; k < 16; k++) {
          const a = (Math.PI * k) / 8,
            r = k % 2 === 0 ? 1 : 0.47
          p.lineTo(x + Math.sin(a) * 15 * r, 64 + Math.cos(a) * 62 * r)
        }
        p.fill()
        p.fillStyle = '#081223'
        p.fillRect(x - 3, 52, 6, 24)
      }
    }).rotateY((s * Math.PI) / 2)
    // Wide arches with inset tyres, split-spoke wheels, brake discs and calipers
    for (const z of [-1.31, 1.32]) {
      const arc: Point[][] = [], liner: Point[][] = []
      for (let k = 0; k <= 72; k++) {
        const a = -0.41 + ((Math.PI + 0.82) * k) / 72
        const edge = (r: number, x: number): Point => [
          s * (x + (z > 0 ? .026 : 0)),
          .343 + Math.sin(a) * r,
          z + Math.cos(a) * r,
        ]
        arc.push([
          edge(.47, .874), edge(.452, .911), edge(.431, .939), edge(.407, .958),
          edge(.388, .969), edge(.378, .971), edge(.371, .969), edge(.366, .962),
        ])
        liner.push([edge(.367, .963), edge(.361, .958), edge(.36, .78)])
      }
      panel(shell, pearl, arc)
      panel(shell, tyre, liner)
      const wheel = new T.Group()
      wheel.position.set(s * 0.846, 0.339, z)
      group.add(wheel)
      wheels.push(wheel)
      const disk = (m: T.Material, x: number, r: number, d: number) =>
        mesh(wheel, new T.CylinderGeometry(r, r, d, 56), m, x * s, 0, 0).rotateZ(Math.PI / 2)
      const tread = new T.LatheGeometry([
        [.245, -.108], [.316, -.114], [.336, -.094], [.341, -.074],
        [.341, .074], [.336, .094], [.321, .111], [.287, .121], [.245, .117],
      ].map(([r,y]) => new T.Vector2(r, y)), 64)
      mesh(wheel, tread, tyre).rotateZ(Math.PI / 2)
      for (const r of [.282, .313]) {
        mesh(wheel, new T.TorusGeometry(r, .0035, 5, 56), carbon, s * .116).rotateY(Math.PI / 2)
      }
      disk(carbon, 0.12, 0.267, 0.018)
      disk(black, 0.132, 0.246, 0.009)
      disk(steel, 0.139, 0.194, 0.008)
      disk(trim, 0.15, 0.089, 0.034)
      mesh(wheel, new T.TorusGeometry(0.253, 0.011, 6, 40), steel, s * 0.14).rotateY(Math.PI / 2)
      mesh(wheel, new T.RingGeometry(.082, .246, 64), motion, s * .18).rotateY(s * Math.PI / 2)
      for (let j = 0; j < 10; j++) {
        const a = (j * Math.PI) / 5
        box(wheel, spoke, s * 0.158, 0.143 * Math.cos(a), 0.143 * Math.sin(a), 0.029, 0.217, 0.034).rotateX(
          a + 0.15,
        )
        if (j % 2 === 0)
          disk(chrome, 0.172, 0.01, 0.009).position.set(s * 0.172, 0.055 * Math.cos(a), 0.055 * Math.sin(a))
      }
    }
    // Projector headlights and amber fog lamps
    rounded(shell, trim, s * 0.604, 0.634, -2.055, 0.511, 0.174, 0.148, 0.06).rotateY(-s * 0.255)
    rounded(shell, ice, s * 0.615, 0.667, -2.128, 0.42, 0.056, 0.045, 0.022).rotateY(-s * 0.255)
    rounded(shell, black, s * 0.674, 0.355, -2.108, 0.287, 0.191, 0.104, 0.042)
    rod(shell, amber, vec(s * 0.663, 0.345, -2.14), vec(s * 0.663, 0.345, -2.168), 0.067, 16)
    glow(shell, 0xff7512, s * 0.663, 0.345, -2.23, 1.34, 0.83, 0.88)
    glow(shell, 0xffddad, s * 0.605, 0.665, -2.236, 1.5, 0.54, 0.56)
    // Tail clusters wrap around the rear corners.
    function lampStrip(m: T.Material, lo: number, hi: number, depth: number, inset = 0) {
      return panel(
        shell,
        m,
        [
          [0.46 + inset, 2.078, 0],
          [0.63, 2.063, 0.006],
          [0.792, 2.032, 0.014],
          [0.876, 1.967, 0.039],
          [0.914, 1.871, 0.062],
          [0.929, 1.715, 0.093],
        ].map(([x, z, dy], j) => [
          [s * (x + depth * 0.64), lo + dy * (j > 2 ? 1.48 : 1), z + depth],
          [s * (x + depth * 0.62), hi + dy * 0.71, z + depth],
        ]),
      )
    }
    lampStrip(trim, 0.632, 0.915, 0.012)
    lampStrip(black, 0.645, 0.904, 0.018, 0.009)
    lampStrip(tint, 0.66, 0.891, 0.023, 0.012)
    lampStrip(led, 0.815, 0.86, 0.033, 0.042)
    lampStrip(led, 0.75, 0.775, 0.035, 0.052)
    lampStrip(basic(0xff8993, 1.37), 0.841, 0.857, 0.041, 0.054)
    lampStrip(basic(0xcc1232), 0.698, 0.713, 0.038, 0.061)
    for (let j = 0; j < 7; j++) {
      const x = .539 + .036 * j
      box(shell, tint, x*s, .753, 2.121 - (x-.54)*.146, .005, .071, .01)
    }
    box(shell, led, 0.505 * s, 0.802, 2.113, 0.026, 0.116, 0.013)
    const halo = glow(shell, 0xff0512, s * 0.693, 0.803, 2.151, 1.18, .82, .22)
    halos.push(halo)
    glow(shell, 0xff1318, s * 0.68, 0.823, 2.172, 1.92, .07, .115)
    // Bumper, vent details and rear wing stays
    rounded(shell, trim, s * 0.752, 0.361, 2.074, 0.195, 0.161, 0.049, 0.024).rotateZ(-s * 0.17)
    rounded(shell, led, s * 0.752, 0.418, 2.098, 0.137, 0.018, 0.009, 0.008)
    for (let j = 0; j < 3; j++) box(shell, carbon, s * 0.755, 0.307 + j * 0.03, 2.103, 0.134, 0.007, 0.012)
    rod(shell, trim, vec(s * 0.542, 1.31, 1.322), vec(s * 0.56, 1.475, 1.532), 0.036, 5)
    rounded(shell, trim, s * 0.864, 1.478, 1.539, 0.028, 0.131, 0.35, 0.012).rotateX(-0.095)
    rod(shell, steel, vec(s * 0.61, 0.203, 1.845), vec(s * 0.61, 0.202, 2.167), 0.089, 20)
    rod(shell, black, vec(s * 0.61, 0.203, 2.167), vec(s * 0.61, 0.202, 2.174), 0.071, 20)
  }
  rounded(shell, trim, 0, 0.636, -2.128, 0.504, 0.104, 0.052, 0.025)
  for (let i = -3; i <= 3; i++) box(shell, carbon, i * 0.058, 0.635, -2.16, 0.014, 0.086, 0.012)
  rod(shell, chrome, vec(0, 0.64, -2.156), vec(0, 0.64, -2.18), 0.049, 6)
  rounded(shell, trim, 0, 0.36, -2.128, 1.003, 0.274, 0.055, 0.026)
  rounded(shell, trim, 0, 0.15, -2.014, 1.893, 0.082, 0.425, 0.036)
  rounded(shell, trim, 0, 0.19, 1.912, 1.82, 0.152, 0.395, 0.055)
  rounded(shell, black, 0, 0.247, 2.088, 1.12, 0.116, 0.051, 0.019)
  for (let i = -3; i <= 3; i++) box(shell, trim, 0.139 * i, 0.163, 2.085, 0.022, 0.127, 0.155)
  rounded(shell, trim, 0, 1.492, 1.514, 1.737, 0.055, 0.263, 0.024).rotateX(-0.093)
  rounded(shell, trim, 0, 1.353, 1.29, 1.46, 0.066, 0.169, 0.03)
  rounded(shell, led, 0, 1.348, 1.386, 0.615, 0.018, 0.012, 0.004)
  rounded(shell, trim, 0, 0.972, 1.867, 1.606, 0.033, 0.26, 0.016)
  rounded(shell, trim, 0, 0.763, 2.084, 0.97, 0.239, 0.049, 0.024)
  rounded(shell, trim, 0, .51, 2.099, .748, .214, .041, .018)
  rounded(shell, black, 0, .51, 2.119, .725, .196, .018, .009)
  decal(shell, 0, 0.51, 2.132, 0.706, 0.18, (p) => {
    p.fillStyle = '#070910'
    p.fillRect(0, 0, 512, 128)
    p.strokeStyle = '#809199'
    p.lineWidth = 4
    p.strokeRect(2, 2, 508, 124)
    p.fillStyle = '#b3bfcb'
    for (const x of [17, 495]) {
      p.beginPath()
      p.arc(x,64,6,0,Math.PI*2)
      p.fill()
    }
    p.fillStyle = '#fbffff'
    p.font = 'bold 116px Arial'
    p.textAlign = 'center'
    p.fillText('WNA 130', 256, 106, 441)
  })
  decal(shell, 0, 0.764, 2.114, 0.74, 0.163, (p) => {
    p.fillStyle = '#efefef'
    p.textAlign = 'center'
    p.font = 'bold 34px Arial'
    p.fillText('P   R   O   T   O   N', 256, 108)
    p.lineWidth = 6
    p.strokeStyle = '#e3f2ff'
    p.beginPath()
    p.arc(256, 35, 28, 0, Math.PI * 2)
    p.stroke()
    p.font = 'italic bold 43px Arial'
    p.fillText('P', 255, 50)
  })
  decal(shell, 0.344, 1.123, 1.622, 0.521, 0.124, (p) => {
    p.fillStyle = '#efffff'
    p.font = 'italic 900 73px Arial'
    p.fillText('R3', 25, 92)
    p.fillStyle = '#ff2843'
    p.fillRect(127, 40, 12, 51)
    p.fillStyle = '#efffff'
    p.font = 'italic bold 36px Arial'
    p.fillText('MOTORSPORTS', 157, 85)
  }).rotateX(-0.96)
  line(
    shell,
    black,
    [
      [-0.51, 1.039, 1.746],
      [0, 1.051, 1.73],
      [0.12, 1.05, 1.73],
    ],
    0.014,
  )
  rounded(shell, basic(0xff0089, 1.5), 0, 0.119, 2.084, 1.29, 0.009, 0.019, 0.004)
  const exhaustFlares: T.Sprite[] = []
  for (const s of [-1, 1]) {
    const f = glow(shell, 0x38ffec, s * 0.61, 0.203, 2.24, 0.68, 0.52, 0)
    exhaustFlares.push(f)
  }
  mergeParts(shell)
  wheels.forEach(mergeParts)
  return {
    group,
    update(state: Drive, angle: number, flash = 0, turbo = 0) {
      // Pitch the whole contact frame along the road before applying slip.
      group.rotation.set(.064, -angle, 0, 'YXZ')
      group.rotateY(-state.slip)
      shell.rotation.z = -state.steer * .018
      const blur = T.MathUtils.smoothstep(state.speed, 2, 32)
      spoke.opacity = 1 - .73 * blur
      motion.opacity = .31 * blur
      wheels.forEach((w) => {
        w.rotation.set(
          -state.distance / 0.341,
          w.position.z < 0 ? -state.steer * 0.14 + state.slip * 0.38 : 0,
          0,
          'YXZ',
        )
      })
      ice.color.setRGB(0.71 * (3.5 + flash * 4.5), 0.96 * (3.5 + flash * 4.5), 1.0 * (3.5 + flash * 4.5))
      led.color.setRGB(state.braking ? 6 : 2.85, 0.016, 0.039)
      halos.forEach((h) => (h.material.opacity = state.braking ? .45 : .14))
      const flareAlpha = turbo > 0.05 ? (.32 + .26 * Math.sin(state.elapsed * 48)) * turbo : 0
      exhaustFlares.forEach((f, i) => {
        f.material.opacity = flareAlpha
        const s = 0.6 + turbo * (0.45 + 0.18 * Math.sin(state.elapsed * 62 + i * 2.1))
        f.scale.set(0.68 * s, 0.52 * s, 1)
      })
    },
  }
}
