// Stryker disable all: it draws, which a person checks
import {
  CustomBlending,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  type Material,
  Mesh,
  OneFactor,
  OrthographicCamera,
  type PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget
} from 'three'

const opening = 0.155
const goldenAngle = 2.399963

const passThrough = 'varying vec2 place; void main() { place = uv; gl_Position = vec4(position.xy, 0., 1.); }'

const addShot = `varying vec2 place;
uniform sampler2D shot;
uniform float share;
void main() { gl_FragColor = vec4(texture2D(shot, place).rgb * share, 1.); }`

const develop = `varying vec2 place;
uniform sampler2D shots;
uniform float aspect, second;
float beam(vec2 from, float angle, float width, float strength) {
  vec2 along = vec2(cos(angle), sin(angle));
  float aside = abs(from.x * along.y - from.y * along.x), far = dot(from, along);
  return far < 0. ? 0. : smoothstep(width * (.25 + far), 0., aside) * strength * exp(-far * .95);
}
void main() {
  vec3 colour = texture2D(shots, place).rgb, glow = vec3(0.);
  for (int i = 0; i < 8; i++) {
    float angle = float(i) * .785;
    glow += textureLod(shots, place + vec2(cos(angle) / aspect, sin(angle)) * (.02 + .012 * mod(float(i), 3.)), 5.).rgb;
  }
  glow /= 8.;
  colour += max(glow - .62, 0.) * .35;
  vec2 from = vec2((place.x - 1.) * aspect - .06, place.y - 1.12);
  float beams = beam(from, 3.62 + .03 * sin(second * .23), .13, .30 + .06 * sin(second * .7))
    + beam(from, 3.86 + .04 * sin(second * .17 + 1.), .07, .22 + .06 * sin(second * .9 + 2.))
    + beam(from, 3.42 + .03 * sin(second * .29 + 3.), .06, .16);
  colour += beams * vec3(1., .74, .4) * .85;
  colour *= 1. - .2 * smoothstep(.45, 1.05, length((place - .5) * vec2(1.1, 1.)));
  colour = mix(colour, 1. - exp(-colour * 1.55), smoothstep(.55, 1.2, max(colour.r, max(colour.g, colour.b))) * .75);
  gl_FragColor = vec4(colour, 1.);
  #include <colorspace_fragment>
}`

const newFilm = (): WebGLRenderTarget =>
  new WebGLRenderTarget(2, 2, {type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter})

const wholeScreen = (material: Material): Scene => {
  const screen = new Mesh(new PlaneGeometry(2, 2), material)
  screen.frustumCulled = false
  return new Scene().add(screen)
}

export class Lens {
  readonly #renderer: WebGLRenderer
  readonly #shot = newFilm()
  readonly #shots = newFilm()
  readonly #flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  readonly #adding = new ShaderMaterial({
    uniforms: {shot: {value: this.#shot.texture}, share: {value: 1}},
    vertexShader: passThrough,
    fragmentShader: addShot,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    depthTest: false,
    depthWrite: false
  })
  readonly #developing = new ShaderMaterial({
    uniforms: {shots: {value: this.#shots.texture}, aspect: {value: 1}, second: {value: 0}},
    vertexShader: passThrough,
    fragmentShader: develop,
    depthTest: false,
    depthWrite: false
  })
  readonly #addition = wholeScreen(this.#adding)
  readonly #print = wholeScreen(this.#developing)

  constructor(renderer: WebGLRenderer) {
    this.#renderer = renderer
    this.#shots.depthBuffer = false
    this.#shots.texture.generateMipmaps = true
    this.#shots.texture.minFilter = LinearMipmapLinearFilter
  }

  resize(width: number, height: number): void {
    this.#shot.setSize(width, height)
    this.#shots.setSize(width, height)
    this.#developing.uniforms.aspect!.value = width / height
  }

  confusionOf(camera: PerspectiveCamera, samples: number): number {
    return ((opening * camera.projectionMatrix.elements[5]! * this.#shot.height) / Math.sqrt(samples)) * 1.4
  }

  take(world: Scene, camera: PerspectiveCamera, focus: number, samples: number, second: number): void {
    const renderer = this.#renderer
    renderer.shadowMap.needsUpdate = true
    renderer.setRenderTarget(this.#shots)
    renderer.setClearColor(0, 1)
    renderer.clear()
    const place = camera.position.clone()
    const across = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0)
    const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1)
    const projection = camera.projectionMatrix.elements
    const [sideways, upwards] = [projection[8]!, projection[9]!]
    this.#adding.uniforms.share!.value = 1 / samples
    for (let sample = 0; sample < samples; sample++) {
      const radius = opening * Math.sqrt((sample + 0.5) / samples)
      const x = radius * Math.cos(sample * goldenAngle)
      const y = radius * Math.sin(sample * goldenAngle)
      camera.position.copy(place).addScaledVector(across, x).addScaledVector(up, y)
      camera.updateMatrixWorld()
      projection[8] = sideways - (projection[0]! * x) / focus + ((((sample * 0.618034) % 1) - 0.5) * 2) / this.#shot.width
      projection[9] = upwards - (projection[5]! * y) / focus + ((((sample * 0.754878) % 1) - 0.5) * 2) / this.#shot.height
      renderer.setRenderTarget(this.#shot)
      renderer.clear()
      renderer.render(world, camera)
      this.#shots.texture.generateMipmaps = sample === samples - 1
      renderer.setRenderTarget(this.#shots)
      renderer.render(this.#addition, this.#flat)
    }
    projection[8] = sideways
    projection[9] = upwards
    camera.position.copy(place)
    camera.updateMatrixWorld()
    this.#developing.uniforms.second!.value = second
    renderer.setRenderTarget(null)
    renderer.clear()
    renderer.render(this.#print, this.#flat)
  }

  dispose(): void {
    this.#shot.dispose()
    this.#shots.dispose()
  }
}
