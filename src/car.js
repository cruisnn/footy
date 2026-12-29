import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { glow } from './arena.js'

const V = (x, y, z) => new T.Vector3(x, y, z)
const pi = Math.PI
// Each station specifies longitudinal position, half width, sill and upper surface.
const body = [
  [-57, 26, -9, -3],
  [-51, 33, -11, 0],
  [-20, 33, -12, 3],
  [16, 34, -12, 4],
  [42, 34, -12, 5],
  [55, 32, -10, 2],
]
const glass = [
  [-26, 27, 2, 3],
  [-6, 24, 2, 15],
  [17, 23, 2, 15],
  [37, 27, 3, 5],
]
const roof = [
  [-9, 22, 14, 15],
  [-5, 23, 14, 17],
  [16, 23, 14, 17],
  [22, 22, 12, 15],
]
const splitter = [
  [-69, 21, -11, -8],
  [-65, 33, -12, -6],
  [-59, 35, -12, -6],
  [-53, 34, -12, -7],
]
const axles = [-35, 36]
function crossSection([z, w, b, t]) {
  const d = Math.min(3, (t - b) * 0.34)
  return [
    [-w + 3, b],
    [w - 3, b],
    [w, b + d],
    [w - (t - b) * 0.09, t - d],
    [w - 4, t],
    [4 - w, t],
    [-w + (t - b) * 0.09, t - d],
    [-w, b + d],
  ].map(([x, y]) => [x, y, z])
}
function shell(stations) {
  const points = [],
    indices = []
  for (const [i, s] of stations.entries()) {
    points.push(...crossSection(s).flat())
    const offset = i * 8
    for (let j = 0; j < 8; j++) {
      const a = offset + j,
        b = offset + ((j + 1) % 8)
      if (i) indices.push(a - 8, b - 8, b, b, a, a - 8)
      if (j > 0 && j < 7) {
        if (!i) indices.push(0, b, a)
        if (i === stations.length - 1) indices.push(offset, a, b)
      }
    }
  }
  return surface(points, indices)
}

function surface(points, indices) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  if (indices) geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function standard(color, metalness = 0.36, roughness = 0.35) {
  return new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide })
}
function unlit(color) {
  return new T.MeshBasicMaterial({ color, side: T.DoubleSide })
}

// Bake static detail by material so the wheels, vents and suspension have no per-frame draw cost.
function factory(group) {
  const buckets = new Map()
  function part(geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    geometry.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    geometry.deleteAttribute('uv')
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (!buckets.has(material)) buckets.set(material, [])
    buckets.get(material).push(g)
  }
  function box(mat, x, y, z, w, h, d, r = 0, rx = 0, ry = 0, rz = 0) {
    part(r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz)
  }
  function rod(mat, a, b, r) {
    const d = b.clone().sub(a)
    const rod = new T.CylinderGeometry(r, r, d.length(), 8)
    rod.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()))
    part(rod, mat, ...a.clone().lerp(b, 0.5).toArray())
  }
  function finish() {
    for (const [mat, geos] of buckets) group.add(new T.Mesh(mergeGeometries(geos), mat))
  }
  return { part, box, rod, finish }
}

export function buildCar() {
  const car = new T.Group()
  const { part, box, rod, finish } = factory(car)
  const yellow = standard(0xff9800, 0.26, 0.24),
    gold = standard(0xff6a00, 0.32, 0.29)
  const lemon = standard(0xffbe11, 0.33, 0.23),
    black = standard(0x0b1020, 0.41, 0.39)
  const carbon = standard(0x1e2636, 0.58, 0.32),
    rubber = standard(0x080a11, 0.05, 0.79)
  const silver = standard(0x9caec9, 0.72, 0.24),
    gunmetal = standard(0x445271, 0.67, 0.26)
  const windows = standard(0x103052, 0.6, 0.16),
    windscreen = standard(0x276294, 0.41, 0.14)
  const led = unlit(0xe4fcff),
    brake = unlit(0xff1628),
    white = unlit(0xffe6a1),
    fire = unlit(0xff7108)
  part(shell(body), yellow)
  part(shell(glass), windows)
  part(shell(roof), lemon)
  box(windscreen, 0, 9.3, -16.2, 42, 0.75, 22, 0.35, 0.535 * -1)
  box(black, 0, -10, 0, 52, 10, 106, 3)
  box(carbon, 0, -14, 0, 33, 3, 86, 1)
  for (let k = -2; k <= 2; k++) box(black, k * 6, -15.5, 0, 2, 1.4, 78)
  // Braced carbon floor and orange skid strips distinguish the belly in a tumble.
  for (const s of [-1, 1]) {
    box(gunmetal, s * 21, -15, 0, 3.8, 2.4, 87, 0.9)
    for (const end of [-1, 1]) {
      rod(gunmetal, V(s * 21, -16, end * 38), V(0, -16, end * 18), 1.4)
    }
    box(fire, s * 21, -16.3, 0, 2.6, 0.45, 37)
  }
  part(shell(splitter), black)
  box(carbon, 0, -12.5, -57, 65, 2, 12, 0.8)
  box(gunmetal, 0, -6, -58, 22, 5, 2, 0.8)
  for (let i = -4; i <= 4; i++) box(black, i * 2.35, -6, -59, 1.3, 4, 1)
  // Wide rear diffuser, vents, brake LEDs, roll cage and a dual plane spoiler.
  box(black, 0, -5, 52, 65, 16, 8, 2)
  box(carbon, 0, -10, 55, 60, 7, 5, 1.7)
  box(gold, 0, 2, 51, 60, 3, 7, 1)
  for (let i = -3; i <= 3; i++) box(black, i * 7, -12, 55, 1.7, 7, 6, 0.45, 0.26)
  box(black, 0, 15, 50, 73, 3, 12, 1.1, -0.12)
  box(yellow, 0, 16.9, 50, 72, 1.1, 11, 0.4, -0.12)
  box(carbon, 0, 13, 51, 65, 1, 8, 0.35, -0.2)
  box(brake, 0, 14.4, 56.15, 30, 0.85, 0.7, 0.25)
  box(black, 0, 17.1, 4, 12, 0.32, 25)
  box(black, 0, 17.9, 10, 16, 2.1, 10, 1)
  box(gunmetal, 0, 17.5, 5, 12, 1, 1)
  // The white hood chevron points along local -Z, toward the running lights.
  box(black, 0, 2.15, -37, 21, 0.48, 33, 0, -0.093)
  const chevron = surface(
    [0, 5, 0, 9, -1, 0, 9, -5, 0, 0, 1, 0, -9, -5, 0, -9, -1, 0],
    [0, 3, 1, 1, 3, 2, 0, 5, 3, 3, 5, 4],
  )
  part(chevron, led, 0, 1.65, -46.5, -pi / 2 - 0.093)
  box(carbon, 0, 3, -32, 23, 2.2, 11, 1, -0.15)
  for (let i = 0; i < 4; i++) box(black, 0, 4.2, -36 + 2.6 * i, 19, 0.61, 1.5, 0.3, -0.25)
  for (const s of [-1, 1]) {
    const side = (x, y, z) => V(s * x, y, z)
    box(black, s * 30, -10, 0, 8, 6, 47, 1.5)
    box(gold, s * 34, -9.6, 0, 4, 4, 46, 1)
    box(black, s * 35, -6, 0, 2.7, 4.3, 40, 0.75)
    for (let i = 0; i < 3; i++) box(lemon, s * 36.5, -6, 7 + 4 * i, 0.4, 4, 2, 0, 0.42)
    box(yellow, s * 33, 0, 0, 4, 8, 45, 1.5)
    box(black, s * 35.1, 0.2, 0, 0.36, 5, 16, 0, 0.5)
    box(lemon, s * 35.4, 0.2, 0, 0.42, 4, 10, 0, 0.5)
    box(black, s * 32, 3, -16, 8, 3, 6, 1)
    box(lemon, s * 36, 4, -16, 5, 3.8, 7, 1)
    rod(yellow, side(25, 2, -26), side(21.3, 15, -6), 1.25)
    rod(carbon, side(26, 3, 8), side(22.7, 14, 8), 1.75)
    rod(yellow, side(26, 3, 34), side(21.5, 15, 17), 2.1)
    rod(black, side(22, 4, 36), side(19, 14, 21), 1.1)
    rod(carbon, side(14, 3, 37), side(20, 14, 50), 1.6)
    box(black, s * 36, 15, 50, 2, 7, 15, 0.8, -0.16)
    box(yellow, s * 37, 16, 50, 1, 4, 14, 0.32, -0.16)
    box(black, s * 9, 17.08, 4, 1.5, 0.26, 24)
    box(black, s * 13, 2.4, -35, 1.6, 0.38, 26, 0, -0.09)
    box(black, s * 22, -3.5, -55, 18, 7, 6, 1.4, 0, -s * 0.2)
    box(led, s * 22, -2.7, -58, 16, 3.1, 2, 0.7, 0, -s * 0.2)
    box(led, s * 32.5, 2.6, -51, 10, 2.1, 3.5, 0.8, 0, -s * 0.34)
    glow(car, s * 22, -2.7, -60, 31, 15, 0x82cfff, 0.85)
    box(black, s * 23, -1, 55, 17, 7, 4, 1.3)
    box(brake, s * 23, 0, 57, 15, 2.1, 1.1, 0.5)
    box(brake, s * 26, -2.5, 57, 9, 0.8, 1, 0.28)
    glow(car, s * 23, 0, 58, 27, 14, 0xff1212, 0.85)
    for (const [r, d, z, mat] of [
      [7.5, 10, 53, gunmetal],
      [6.6, 8, 55, carbon],
      [5.3, 8, 55.3, fire],
      [3.6, 8, 55.6, white],
    ]) {
      part(new T.CylinderGeometry(r, r, d, 24), mat, 10 * s, -5, z, pi / 2)
    }
    part(new T.TorusGeometry(6.6, 0.64, 8, 32), silver, s * 10, -5, 59)
    glow(car, s * 10, -5, 61, 32, 32, 0xff6415, 0.95)
    glow(car, s * 10, -5, 61, 15, 15, 0xffebcc, 0.97)
    for (const z of axles) {
      // Raised, faceted fenders wrap the top of each exposed tire.
      const k = z > 0 ? 1 : -1
      box(black, s * 32, 1, z, 13, 8, 32, 2)
      box(yellow, s * 31.4, 4, z, 14, 5, 30, 1.7)
      box(lemon, s * 30, 6, z - k * 2, 9, 2, 21, 0.9)
      box(gold, s * 32, 1, z + k * 15, 12, 6, 9, 1.3, k * 0.55)
      for (let i = -1; i <= 1; i++) box(carbon, s * 30, 7.15, z + 4 * i, 7, 0.6, 2, 0.27)
      const cy = -5.3
      function disc(x, r, d, mat) {
        part(new T.CylinderGeometry(r, r, d, 40), mat, s * x, cy, z, 0, 0, pi / 2)
      }
      function hoop(x, r, t, mat) {
        part(new T.TorusGeometry(r, t, 8, 40), mat, s * x, cy, z, 0, pi / 2)
      }
      disc(35.3, 12.6, 11.1, rubber)
      hoop(39, 10.7, 2.25, rubber)
      hoop(31, 10.7, 2.05, rubber)
      for (let j = 0; j < 32; j++) {
        const a = (j * pi) / 16
        box(
          black,
          s * 35.6,
          cy + Math.cos(a) * 12.55,
          z + Math.sin(a) * 12.55,
          9.4,
          0.44,
          1.8,
          0,
          a,
          0.13 * s,
        )
      }
      disc(40.61, 8.85, 1.2, carbon)
      hoop(41.3, 8.35, 0.72, silver)
      hoop(41.45, 7.5, 0.33, gold)
      disc(41.24, 7.13, 0.34, black)
      for (let j = 0; j < 7; j++) {
        const a = (j * pi * 2) / 7
        box(silver, s * 41.7, cy + Math.cos(a) * 4.6, z + Math.sin(a) * 4.6, 0.58, 6.8, 1.05, 0, a + 0.16)
      }
      disc(41.57, 2.65, 0.86, gunmetal)
      disc(41.98, 1.52, 0.25, yellow)
    }
  }
  finish()
  // Fit the painted geometry to the trainer dimensions, excluding the light sprites.
  const bounds = new T.Box3()
  for (const mesh of car.children) if (mesh.isMesh) bounds.expandByObject(mesh)
  car.scale.copy(V(84, 36, 118)).divide(bounds.getSize(V()))
  return car
}

export function buildGhost() {
  const group = new T.Group()
  const { part, rod, finish } = factory(group)
  const edge = new T.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false })
  const fill = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const dim = edge.clone()
  dim.opacity = 0.32
  const arrow = edge.clone()
  arrow.opacity = 0.99
  arrow.side = T.DoubleSide
  function line(points, radius = 0.27, mat = edge) {
    for (let i = 1; i < points.length; i++) rod(mat, V(...points[i - 1]), V(...points[i]), radius)
  }
  for (const stations of [body, glass, roof]) {
    part(shell(stations), fill)
    const contours = stations.map(crossSection)
    for (const i of [0, 1, 3, 4, 5, 6])
      line(
        contours.map((c) => c[i]),
        0.4,
      )
    for (const [j, c] of contours.entries()) {
      const end = j === 0 || j === contours.length - 1
      line([...c, c[0]], end ? 0.4 : 0.17, end ? edge : dim)
    }
  }
  for (const s of [-1, 1]) {
    line(
      [
        [s * 15, 3, 36],
        [s * 20, 15, 49],
        [s * 36, 15, 49],
        [s * 36, 15, 56],
        [-s * 36, 15, 56],
      ],
      0.34,
    )
    line(
      [
        [s * 28, -11, 0],
        [s * 28, -11, 51],
        [-s * 28, -11, 51],
      ],
      0.25,
    )
    line(
      [
        [s * 8, 3, -23],
        [s * 8, 0, -50],
      ],
      0.31,
    )
    for (const z of axles) {
      for (const [x, r, mat] of [
        [41, 13, edge],
        [41, 8, edge],
        [30, 13, dim],
      ]) {
        part(new T.TorusGeometry(r, 0.42, 5, 32), mat, s * x, -5, z, 0, pi / 2)
      }
      part(new T.CylinderGeometry(13, 13, 11, 28), fill, s * 35, -5, z, 0, 0, pi / 2)
      for (let j = 0; j < 8; j++) {
        const a = (j * pi) / 4
        const y = -5 + 13 * Math.cos(a),
          end = z + 13 * Math.sin(a)
        line(
          [
            [s * 30, y, end],
            [s * 41, y, end],
          ],
          0.18,
          dim,
        )
      }
    }
  }
  // An arrow continuing from the hood marks the nose. A triangular dorsal
  // vane and two bars point out of the roof, rotating with the goal.
  line(
    [
      [0, 0, -53],
      [0, 0, -87],
    ],
    1.1,
    arrow,
  )
  line(
    [
      [0, 17, -4],
      [0, 59, 6],
      [0, 17, 22],
      [0, 17, -4],
    ],
    0.66,
  )
  part(surface([0, 17, -4, 0, 59, 6, 0, 17, 22]), dim)
  for (const h of [65, 72])
    line(
      [
        [-7, h, 4],
        [0, h + 5, 4],
        [7, h, 4],
      ],
      1.1,
      arrow,
    )
  finish()
  group.scale.setScalar(1.09)
  group.children.forEach((o) => (o.renderOrder = o.material === fill ? 2 : 3))
  const cyan = new T.Color(0x22edff),
    amber = new T.Color(0xffb321),
    green = new T.Color(0x42ff9c)
  const tint = (error) => {
    const a = T.MathUtils.smoothstep(error, 0.17, 1.24)
    edge.color
      .copy(amber)
      .lerp(cyan, a)
      .lerp(green, 1 - T.MathUtils.smoothstep(error, 0.08, 0.23))
    for (const m of [fill, dim, arrow]) m.color.copy(edge.color)
    fill.opacity = 0.065 + a * 0.05
  }
  return { group, tint, color: edge.color }
}
