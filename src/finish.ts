import {
  ACESFilmicToneMapping, CanvasTexture, Color, DataTexture, EquirectangularReflectionMapping,
  FloatType, HalfFloatType, LinearMipmapLinearFilter, Mesh, OrthographicCamera, PCFShadowMap,
  PlaneGeometry, PMREMGenerator, RGBAFormat, Scene, ShaderMaterial, SRGBColorSpace,
  Texture, Vector2, WebGLRenderTarget, type WebGLRenderer,
} from 'three'

// A small HDR light probe. The open shopfront and the rows of pendant lights
// are in the same directions as the blue fill and tungsten key on the table.
export function kopitiamLight(renderer: WebGLRenderer) {
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.95
  renderer.outputColorSpace = SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const w = 256, h = w / 2
  const pixels = new Float32Array(w * h * 4)
  for (let v = 0; v < h; v++) {
    const lat = (v / h - 0.5) * Math.PI
    for (let u = 0; u < w; u++) {
      const lon = (u / w - 0.5) * Math.PI * 2
      const x = Math.cos(lat) * Math.cos(lon), y = Math.sin(lat), z = Math.cos(lat) * Math.sin(lon)
      const tint = new Color().setRGB(0.06, 0.055, 0.058)
      if (x > 0.75 && z > -0.3 && Math.abs(y) < 0.43 && Math.cos(z * 25) < 0.86)
        tint.setRGB(0.85, 1.95, 3.4)
      if (x < -0.4 && y > 0.18 && Math.sin(x * 14) < -0.15 && z > 0.21)
        tint.setRGB(5.8, 3.8, 1.95)
      if (Math.abs(y + 0.68) < 0.035 && z > 0.3) tint.setRGB(2.1, 1.8, 1.6)
      if (Math.hypot(x + 0.18, y - 0.27) < 0.085 && z > 0) tint.setRGB(17, 13, 9)
      pixels.set([tint.r, tint.g, tint.b, 1], (v * w + u) * 4)
    }
  }
  const hdr = new DataTexture(pixels, w, h, RGBAFormat, FloatType)
  hdr.mapping = EquirectangularReflectionMapping
  hdr.needsUpdate = true
  const pmrem = new PMREMGenerator(renderer)
  const environment = pmrem.fromEquirectangular(hdr)
  pmrem.dispose()
  hdr.dispose()
  return environment
}

// Red stores bump height, green stores roughness. A shared fine-grain finish
// keeps the grain continuous across the illustrated faces and cut edges.
export function finishMaps(source?: HTMLImageElement) {
  const surface = document.createElement('canvas')
  surface.width = source?.naturalWidth ?? 768
  surface.height = source?.naturalHeight ?? 512
  const ctx = surface.getContext('2d')!
  if (source) ctx.drawImage(source, 0, 0)
  const img = ctx.getImageData(0, 0, surface.width, surface.height)
  const data = img.data
  let seed = 130
  for (let i = 0; i < data.length; i += 4) {
    seed = Math.imul(1664525, seed) + 1013904223 | 0
    const noise = (seed >>> 0) / 4294967296 - 0.5
    const v = source ? (data[i] - 112) * 1.7 + noise * 21 : noise * 85
    data[i] = 127 + v
    data[i + 1] = 197 - v * 0.87
    data[i + 2] = 128
    data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return new CanvasTexture(surface)
}

export function pigment(image: HTMLImageElement) {
  const map = new Texture(image)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  map.needsUpdate = true
  return map
}

// The still life is re-lit at the display resolution only when its framing
// changes. Isolate HDR energy before blurring to avoid haze over the dark wood.
export async function expose(renderer: WebGLRenderer, scene: Scene, camera: OrthographicCamera) {
  const gl = renderer.getContext()
  if (!gl.getExtension('EXT_color_buffer_float')) {
    renderer.render(scene, camera)
    const canvas = document.createElement('canvas')
    canvas.width = renderer.domElement.width
    canvas.height = renderer.domElement.height
    canvas.getContext('2d')!.drawImage(renderer.domElement, 0, 0)
    renderer.clear()
    return canvas
  }
  const { x: w, y: h } = renderer.getDrawingBufferSize(new Vector2())
  const beauty = new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: 4 })
  const glow = new WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), {
    type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter,
  })
  renderer.setRenderTarget(beauty)
  renderer.render(scene, camera)
  const quad = new PlaneGeometry(2, 2)
  const vertexShader = `
    varying vec2 st;
    void main(){ st = uv; gl_Position = vec4(position.xy,0.,1.); }
  `
  const extract = new ShaderMaterial({
    uniforms: { frame: { value: beauty.texture } }, vertexShader,
    fragmentShader: `
      uniform sampler2D frame;
      varying vec2 st;
      void main(){
        vec3 c = texture2D(frame,st).rgb;
        float peak = max(c.r,max(c.g,c.b));
        gl_FragColor = vec4(c*smoothstep(1.1,2.7,peak),1.);
      }
    `,
  })
  const grade = new ShaderMaterial({
    uniforms: { frame: { value: beauty.texture }, glow: { value: glow.texture },
      toneMappingExposure: { value: renderer.toneMappingExposure } },
    vertexShader: vertexShader.replace('st = uv;', 'st = vec2(uv.x,1.-uv.y);'),
    toneMapped: false,
    fragmentShader: `
      #include <tonemapping_pars_fragment>
      uniform sampler2D frame, glow;
      varying vec2 st;
      vec3 halo(float radius){
        vec2 d = vec2(exp2(radius)*.45)/vec2(textureSize(glow,0));
        return .25*(textureLod(glow,st+d,radius).rgb+textureLod(glow,st-d,radius).rgb+
            textureLod(glow,st+vec2(d.x,-d.y),radius).rgb+textureLod(glow,st+vec2(-d.x,d.y),radius).rgb);
      }
      void main(){
        vec4 color = texture2D(frame,st);
        color.rgb += .12*halo(1.)+.11*halo(2.5)+.12*halo(4.)+.16*halo(5.5);
        gl_FragColor = sRGBTransferOETF(vec4(ACESFilmicToneMapping(color.rgb),1.));
      }
    `,
  })
  const post = new Mesh(quad, extract)
  post.frustumCulled = false
  renderer.setRenderTarget(glow)
  renderer.render(post, camera)
  post.material = grade
  const output = new WebGLRenderTarget(w,h, { depthBuffer: false })
  renderer.setRenderTarget(output)
  renderer.render(post, camera)
  renderer.setRenderTarget(null)
  quad.dispose()
  extract.dispose()
  grade.dispose()
  beauty.dispose()
  glow.dispose()
  const pixels = new Uint8Array(w*h*4)
  try {
    await renderer.readRenderTargetPixelsAsync(output, 0, 0, w, h, pixels)
    return new ImageData(new Uint8ClampedArray(pixels.buffer),w,h)
  } finally {
    output.dispose()
  }
}
