import {
  BufferGeometry, CanvasTexture, CatmullRomCurve3, DirectionalLight, DoubleSide, Float32BufferAttribute,
  Group, LatheGeometry, Mesh, MeshStandardMaterial, OrthographicCamera, PlaneGeometry, PointLight,
  RepeatWrapping, Scene, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3,
  type Material, type Texture, type WebGLRenderer,
} from 'three'
import type { Layout } from './layout'
import { expose, finishMaps, pigment } from './finish'

// Sweep the millwork profile around the board. Separate strips at each lip
// leave a sharp arris, with a continuous grain through the rounded corners.
function moulding(layout: Layout, materials: Material[]) {
  const { width, height, frame: f, x, y } = layout
  const profile = [
    // Distance from the inner edge, elevation, material of the following strip
    [0, .1, 2], [0, .57, 1], [.04, .64, 1], [.09, .68, 1], [.13, .64, 2],
    [.17, .59, 0], [.23, .65, 0], [.29, .72, 0], [.34, .73, 1], [.38, .75, 3],
    [.61, .75, 1], [.65, .74, 0], [.72, .71, 0], [.82, .63, 1], [.86, .64, 1],
    [.91, .6, 2], [.96, .54, 0], [1, .43, 0], [1, .1, 2], [.96, .01, 2],
  ]
  const positions: number[] = [], tex: number[] = [], indices: number[] = []
  const shape = new BufferGeometry()
  for (let i = 0; i < profile.length - 1; i++) {
    const start = indices.length
    let u = 0
    let previous: Vector2 | undefined
    for (let step = 0; step <= 36; step++) {
      const side = Math.floor(step / 9) % 4
      const a = (side + (step % 9) / 8) * Math.PI / 2
      const cx = (side === 0 || side === 3 ? 1 : -1) * (width / 2 + f * .23)
      const cy = (side < 2 ? 1 : -1) * (height / 2 + f * .23)
      const mid = new Vector2(cx + Math.cos(a) * f * .3, cy + Math.sin(a) * f * .3)
      if (previous) u += previous.distanceTo(mid) / width
      previous = mid
      const n = positions.length / 3
      for (const [s, z] of [profile[i], profile[i+1]]) {
        const r = f * Math.max(0, s - .23)
        const dx = Math.sign(cx) * f * Math.min(0, s - .23)
        const dy = Math.sign(cy) * f * Math.min(0, s - .23)
        positions.push(cx + dx + r * Math.cos(a), cy + dy + r * Math.sin(a), z * f)
        tex.push(u, .12 + s * .12)
      }
      if (step) indices.push(n-2, n-1, n, n, n-1, n+1)
    }
    shape.addGroup(start, indices.length - start, profile[i][2])
  }
  shape.setIndex(indices)
  shape.setAttribute('position', new Float32BufferAttribute(positions, 3))
  shape.setAttribute('uv', new Float32BufferAttribute(tex, 2))
  shape.computeVertexNormals()
  const frame = new Mesh(shape, materials)
  frame.position.set(x + width / 2, -y - height / 2, 0)
  frame.castShadow = true
  return frame
}

function silk() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const dye = ctx.createLinearGradient(0, 0, 0, 512)
  for (const [i, color] of ['#680809','#dd1d06','#ff490c','#ff7122','#ff5512','#ea2408','#700409'].entries())
    dye.addColorStop(i / 6, color)
  ctx.fillStyle = dye
  ctx.fillRect(0, 0, 1024, 512)
  for (let i = 0; i < 1024; i += 32) {
    const fold = ctx.createLinearGradient(i, 0, i + 32, 0)
    fold.addColorStop(0, '#400002e3')
    fold.addColorStop(.16, '#79240052')
    fold.addColorStop(.66, '#ffad5b22')
    fold.addColorStop(.91, '#ffc27e44')
    fold.addColorStop(1, '#6e1a0044')
    ctx.fillStyle = fold
    ctx.fillRect(i, 0, 32, 512)
  }
  ctx.fillStyle = '#ffdb8c40'
  for (let i = 0; i < 512; i += 4) ctx.fillRect(0, i, 1024, 1)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return map
}

function lantern(gold: MeshStandardMaterial, grain: Texture) {
  const lamp = new Group()
  const silkMap = silk()
  const paper = new MeshStandardMaterial({
    map: silkMap, emissiveMap: silkMap, emissive: 0xffdb95, emissiveIntensity: 2.5,
    roughnessMap: grain, bumpMap: grain, bumpScale: .18,
  })
  const cord = new MeshStandardMaterial({ color: 0xa71b07, roughnessMap: grain, bumpMap: grain, bumpScale: .8 })
  paper.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
       #include <emissivemap_fragment>
       float light = max(0., dot(normal, vec3(0.,0.,1.)));
       totalEmissiveRadiance *= vec3(1., .66, .52)*(.08+3.*pow(light,4.));
       totalEmissiveRadiance += pow(light,14.)*vec3(2.,1.,.22);
    `)
  }
  const body = new SphereGeometry(1, 128, 48)
  const { position, uv } = body.attributes
  for (let i = 0; i < position.count; i++) {
    const r = 1 - .012 * Math.cos(uv.getX(i) * Math.PI * 64)
    position.setX(i, position.getX(i) * r)
    position.setZ(i, position.getZ(i) * r)
  }
  body.computeVertexNormals()
  const globe = new Mesh(body, paper)
  globe.scale.y = .84
  lamp.add(globe)
  for (const side of [1, -1]) {
    const cap = new Mesh(new LatheGeometry(
      [[.3,.75],[.36,.77],[.375,.8],[.34,.82],[.33,.89],[.36,.9],[.34,.93],[.09,.93],[.05,1],[0,1]]
        .map(([x,y]) => new Vector2(x,y)), 64), gold)
    cap.rotation.z = side > 0 ? 0 : Math.PI
    lamp.add(cap)
    for (const [r,y,d] of [[.63,.655,.012],[.56,.70,.018],[.333,.858,.027]]) {
      const ring = new Mesh(new TorusGeometry(r, d, 8, 64), y > .8 ? cord : gold)
      ring.rotation.x = Math.PI / 2
      ring.position.y = side * y
      lamp.add(ring)
    }
  }
  const strand = (p: number[][], r: number, material: Material) => {
    const path = new CatmullRomCurve3(p.map(([x,y,z]) => new Vector3(x,y,z)))
    lamp.add(new Mesh(new TubeGeometry(path, 16, r, 6), material))
  }
  strand([[0,.86,0],[.06,1.38,0],[.69,1.85,0],[.7,5.5,-.15]], .03, cord)
  strand([[0,-.9,0],[0,-1.18,0],[-.16,-1.6,-.13]], .042, cord)
  for (let i = 0; i < 4; i++) {
    const bead = new Mesh(new SphereGeometry(i === 1 ? .14 : .078, 20, 16), i === 1 ? cord : gold)
    bead.position.set(-i*i*.012, -1.1 - i * .143, -.03*i)
    lamp.add(bead)
  }
  for (let i = 0; i < 32; i++) {
    const t = i / 32 - .5
    strand([[-.1,-1.52,-.1],[-.26+t*.27,-1.87,-.16],[-.67+t*.38,-2.27,-.14],[-1.05+t*.5,-2.5+Math.sin(i)*.06,-.1]],
      .017, i % 11 ? cord : gold)
  }
  return lamp
}

const still = document.querySelector<HTMLCanvasElement>('#still')!
const timber = new Image()
timber.src = '/scene/walnut.webp'

export class StillLife {
  private layout?: Layout
  private timer = 0
  private decoded = false
  constructor(private renderer: WebGLRenderer, private environment: Texture, private redraw: () => void) {
    timber.decode().then(() => {
      this.decoded = true
      if (this.layout) this.render(this.layout)
    }).catch(() => { /* The underlying CSS table remains usable. */ })
  }
  resize(layout: Layout) {
    const prev = this.layout
    if (prev?.w === layout.w && prev.h === layout.h) return
    this.layout = layout
    if (!this.decoded) return
    clearTimeout(this.timer)
    this.timer = window.setTimeout(() => this.render(layout), prev ? 120 : 48)
  }
  private async render(layout: Layout) {
    const { w, h, compact, side } = layout
    const scene = new Scene()
    scene.environment = this.environment
    scene.environmentIntensity = .34
    const camera = new OrthographicCamera(0, w, 0, -h, .1, 5000)
    camera.position.z = 3000
    const key = new DirectionalLight(0xffd099, 1.45)
    key.target.position.set(.5*w,-.5*h,0)
    key.position.copy(key.target.position).add(new Vector3(-.65*h,.95*h,1.05*h))
    key.castShadow = true
    const extent = .56 * Math.max(w,h)
    Object.assign(key.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, far: h*4 })
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.mapSize.set(2048,2048)
    key.shadow.bias = -.00015
    key.shadow.radius = 5
    scene.add(key, key.target)
    const glow = (color: number, power: number, x: number, y: number, z: number) => {
      const light = new PointLight(color, power * z * z, 0, 2)
      light.position.set(x, -y, z)
      scene.add(light)
    }
    glow(0xffc170, 4, w*.084, .32*h, .28*h)
    glow(0x79dfff, 7, w*.94, .29*h, .27*h)
    const map = pigment(timber)
    const grain = finishMaps(timber)
    map.wrapS = grain.wrapS = RepeatWrapping
    const patina = finishMaps()
    const base = new MeshStandardMaterial({
      map, bumpMap: grain, roughnessMap: grain, bumpScale: .82, roughness: .72, color: 0xabaaab,
    })
    const wood = base.clone()
    wood.roughness = .52
    wood.color.set(0xffe8da)
    wood.emissive.set(0x411902)
    const gold = new MeshStandardMaterial({
      color: 0xffcb6a, metalness: .56, roughness: .44, envMapIntensity: 2.2,
      emissive: 0x54210a, emissiveIntensity: .9,
      roughnessMap: patina, bumpMap: patina, bumpScale: .18, side: DoubleSide,
    })
    const dark = wood.clone()
    dark.color.set(0x522117)
    const enamel = gold.clone()
    enamel.emissive.set(0x02251f)
    enamel.color.set(0x19816e)
    enamel.metalness = .24
    const desk = new Mesh(new PlaneGeometry(w, h), base)
    desk.position.set(w/2, -h/2, 0)
    desk.receiveShadow = true
    scene.add(desk, moulding(layout, [wood,gold,dark,enamel]))
    if (!compact) {
      const lamp = lantern(gold, patina)
      const r = Math.min(.077*h, .235*side)
      const x = w - .28*side, y = .902*h
      lamp.scale.setScalar(r)
      lamp.rotation.z = -.9
      lamp.position.set(x,-y,r*1.04)
      scene.add(lamp)
      glow(0xff7313, 26, x, y, r*.85)
    }
    const renderer = this.renderer
    const exposure = expose(renderer, scene, camera)
    this.redraw()
    const surfaces = new Set<MeshStandardMaterial>()
    scene.traverse(obj => {
      if (obj instanceof Mesh) {
        obj.geometry.dispose()
        for (const m of [obj.material].flat()) surfaces.add(m)
      }
    })
    for (const m of surfaces) {
      m.map?.dispose()
      m.dispose()
    }
    grain.dispose()
    patina.dispose()
    key.shadow.dispose()
    const result = await exposure
    if (this.layout?.w !== w || this.layout.h !== h) return
    still.width = result.width
    still.height = result.height
    const ctx = still.getContext('2d')!
    if (result instanceof ImageData) ctx.putImageData(result, 0, 0)
    else ctx.drawImage(result, 0, 0)
    still.parentElement!.classList.add('lit')
  }
}
