import * as T from 'three'

function canvasMap(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

export const flare = canvasMap(128, 128, (ctx) => {
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [stop, a] of [
    [0, 1],
    [0.075, 0.78],
    [0.2, 0.38],
    [0.48, 0.09],
    [1, 0],
  ])
    g.addColorStop(stop, 'rgba(255,255,255,' + a + ')')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
})

export function glow(parent, x, y, z, width, height, color, opacity = 1) {
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map: flare,
      color,
      opacity,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  s.scale.set(width, height, 1)
  s.position.set(x, y, z)
  parent.add(s)
  return s
}

function seats() {
  const map = canvasMap(2048, 768, (c) => {
    const rect = (x, y, w, h, color) => {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
    const strip = (y, h, color) => rect(0, y, 2048, h, color)
    strip(0, 768, '#101e46')
    for (const y of [8, 264]) {
      strip(y, 3, '#618fda')
      strip(y + 7, 6, '#2c5595')
      strip(y + 15, 23, '#0f1c39')
      for (let x = 0; x < 2048; x += 16) rect(x, y + 21, 12, 4, '#a3dfff')
      for (let j = 0; j < 17; j++) {
        const row = y + 42 + j * 10
        strip(row + 5, 3, '#192f5b')
        for (let i = 0; i < 256; i++) {
          const aisle = i % 32 < 2
          const a = Math.random()
          const color =
            a < 0.36
              ? '#243b75'
              : a < 0.62
                ? '#3863a9'
                : a < 0.75
                  ? '#672da4'
                  : a < 0.9
                    ? '#1b284d'
                    : a < 0.97
                      ? '#739de9'
                      : '#f6f5ff'
          rect(i * 8, row - Math.random() * 4, 6, 8, aisle ? '#111e3f' : color)
        }
      }
      strip(y + 214, 42, '#101a39')
      strip(y + 218, 3, '#328bff')
      strip(y + 224, 2, '#4ec3ff')
      for (let x = 4; x < 2048; x += 12) rect(x, y + 235, 8, 9, '#213b7c')
    }
    strip(519, 6, '#82dcff')
    strip(526, 20, '#234c97')
    strip(550, 108, '#101c3d')
    for (let x = 0; x < 2048; x += 512) {
      c.fillStyle = '#86aeef'
      c.font = 'italic 900 60px sans-serif'
      c.fillText('FOOTY', x + 40, 626)
      for (let i = 0; i < 5; i++) {
        c.fillStyle = 'hsl(208 100% ' + (40 + 10 * i) + '%)'
        c.beginPath()
        const p = x + 300 + 33 * i
        c.moveTo(p, 576)
        for (const [u, v] of [
          [20, 0],
          [42, 28],
          [20, 56],
          [0, 56],
          [22, 28],
        ])
          c.lineTo(p + u, 576 + v)
        c.fill()
      }
    }
    strip(660, 6, '#67bcff')
    strip(669, 99, '#172952')
    for (let x = 0; x < 2048; x += 128) rect(x, 669, 2, 99, '#315896')
    strip(756, 5, '#d3efff')
  })
  map.wrapS = T.RepeatWrapping
  map.repeat.x = -9
  return map
}

function lightBank() {
  return canvasMap(512, 128, (c) => {
    c.fillStyle = '#152754'
    c.fillRect(0, 0, 512, 128)
    c.shadowBlur = 20
    c.shadowColor = '#96ceff'
    c.fillStyle = 'white'
    for (let x = 12; x < 500; x += 35) {
      for (let y = 12; y < 120; y += 37) c.fillRect(x, y, 26, 28)
    }
  })
}

function field() {
  const material = new T.ShaderMaterial({
    vertexShader: `
      varying vec2 p;
      void main(){
        p = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      float ring(float r, float d, float width){
        float aa = max(fwidth(d),0.01);
        return 1. - smoothstep(width,width+aa,abs(r-d));
      }
      void main(){
        float d = length(p);
        vec2 uv = p/192.;
        vec2 line = abs(fract(uv-.5)-.5)/fwidth(uv);
        float grid = 1. - min(min(line.x,line.y),1.);
        float marks = ring(840.,d,5.) + ring(2890.,d,8.) + ring(0.,p.x,4.);
        vec3 col = mix(vec3(.033,.080,.184),vec3(.11,.23,.47),pow(min(1.,d/3140.),2.));
        col += vec3(.032,.086,.16) * grid * .75;
        col += vec3(.06,.13,.21) * marks;
        col += vec3(.02,.05,.097) * (1.-smoothstep(0.,220.,abs(d-840.)));
        col += vec3(.025,.056,.12) * (1.-smoothstep(0.,320.,abs(d-2890.)));
        col += vec3(.041,.122,.29) * (smoothstep(2500.,3100.,d));
        gl_FragColor = vec4(col,1.);
      }`,
  })
  const floor = new T.Mesh(new T.PlaneGeometry(6800, 6800), material)
  floor.position.y = -1070
  floor.rotation.x = -Math.PI / 2
  floor.rotation.order = 'YXZ'
  floor.rotation.y = 0.68
  return floor
}

export function arena(scene) {
  const map = new T.TextureLoader().load(import.meta.env.BASE_URL + 'dusk.webp')
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = T.MirroredRepeatWrapping
  const sky = new T.Mesh(
    new T.SphereGeometry(16000, 96, 64),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { sky: { value: map } },
      vertexShader: `
      varying vec2 st;
      void main(){
        st = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 st;
      uniform sampler2D sky;
      void main(){
        float v = (st.y-.5)*3.25 + .245;
        vec3 col = texture2D(sky,vec2(st.x*3.22-1.915,v)).rgb;
        col = mix(col*.76,vec3(.001,.003,.022),smoothstep(.75,1.35,v));
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  sky.rotation.y = 0.68
  sky.renderOrder = -10
  scene.add(sky, field())
  const stands = new T.Mesh(
    new T.CylinderGeometry(3520, 3050, 930, 160, 1, true),
    new T.MeshBasicMaterial({ map: seats(), color: 0x637499, side: T.BackSide }),
  )
  stands.position.y = -605
  scene.add(stands)
  const lights = new T.MeshBasicMaterial({ map: lightBank() })
  const beam = new T.MeshBasicMaterial({ color: 0x15244f })
  const base = new T.BoxGeometry(28, 380, 28)
  const panel = new T.PlaneGeometry(484, 120)
  for (let i = 0; i < 4; i++) {
    const bank = new T.Group()
    bank.rotation.y = (i % 2 === 0 ? -0.66 : 0.66) + Math.floor(i / 2) * Math.PI + 0.68
    for (const x of [-120, 120]) {
      const post = new T.Mesh(base, beam)
      post.position.set(x, 35, -3530)
      bank.add(post)
    }
    const boxes = new T.Mesh(panel, lights)
    boxes.position.set(0, 216, -3510)
    boxes.rotation.x = 0.27
    bank.add(boxes)
    glow(bank, 0, 210, -3410, 1920, 1570, 0x73acff, 0.9)
    glow(bank, 0, 210, -3400, 1290, 590, 0xbcfaff, 0.65)
    scene.add(bank)
  }
  // Fine hexagonal containment net, fading up into the skyline.
  const mesh = canvasMap(256, 148, (c) => {
    c.strokeStyle = '#8bc6ff'
    c.lineWidth = 2
    for (let x = -1; x <= 2; x++)
      for (let y = -1; y <= 1; y++) {
        c.beginPath()
        for (let i = 0; i <= 6; i++)
          c.lineTo(
            128 * x + 85.33 * Math.cos((i * Math.PI) / 3),
            (x % 2) * 74 + 148 * y + 85.33 * Math.sin((i * Math.PI) / 3),
          )
        c.stroke()
      }
    c.globalCompositeOperation = 'destination-in'
    c.fillRect(0, 0, 256, 148)
  })
  mesh.wrapS = mesh.wrapT = T.RepeatWrapping
  mesh.repeat.set(50, 5)
  const net = new T.Mesh(
    new T.CylinderGeometry(3580, 3510, 1260, 128, 1, true),
    new T.MeshBasicMaterial({
      map: mesh,
      transparent: true,
      opacity: 0.21,
      side: T.BackSide,
      depthWrite: false,
    }),
  )
  net.position.y = 485
  scene.add(net)

  // A level reference plane suspended above the field.
  for (const [r, w, a] of [
    [94, 0.68, 0.26],
    [101, 0.34, 0.29],
    [102, 1.5, 0.62],
  ]) {
    const ring = new T.Mesh(
      new T.RingGeometry(r, r + w, 160),
      new T.MeshBasicMaterial({
        color: 0x6cb3ff,
        opacity: a,
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = -66
    if (r > 101) {
      ring.geometry = new T.RingGeometry(r, r + w, 160, 1, 0, 0.24)
      for (let i = 0; i < 8; i++) {
        const arc = ring.clone()
        arc.rotateZ((i * Math.PI) / 4 - 0.12)
        scene.add(arc)
      }
    } else scene.add(ring)
  }
  const pos = []
  for (let i = 0; i < 510; i++) {
    const p = new T.Vector3().randomDirection().multiplyScalar(480 + Math.random() * 800)
    pos.push(p.x, p.y, p.z)
  }
  const dust = new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pos, 3)),
    new T.PointsMaterial({
      size: 6.5,
      map: flare,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      color: 0xc3ebff,
    }),
  )
  scene.add(dust)
  return dust
}
