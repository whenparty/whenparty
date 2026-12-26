// Stryker disable all: it draws, which a person checks
import {AdditiveBlending, BufferAttribute, BufferGeometry, type IUniform, Points, Scene, ShaderMaterial, type Vector3} from 'three'

const motes = 70

const float = `attribute float seed;
uniform float second, focus, sharpness;
uniform vec3 centre;
varying float light;
void main() {
  vec3 drift = fract(position + vec3(.011 * sin(seed * 40.), .006 + .006 * seed, .009 * cos(seed * 30.)) * second);
  vec3 world = (drift - vec3(.5, .1, .5)) * vec3(8., 4.2, 8.) + vec3(centre.x, 0., centre.z);
  world.x += .2 * sin(second * .4 + seed * 20.);
  vec4 seen = viewMatrix * vec4(world, 1.);
  gl_Position = projectionMatrix * seen;
  float blur = abs(1. / focus + 1. / seen.z) * focus * .3;
  gl_PointSize = sharpness * (2.4 + blur * 300. * seed);
  float twinkle = sin(second * (.6 + seed) + seed * 50.);
  light = (.35 + .65 * twinkle * twinkle) / (1. + blur * 42.) * smoothstep(0., .15, drift.y) * smoothstep(1., .8, drift.y);
}`

const shine = `varying float light;
void main() {
  float radius = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vec3(1., .86, .6) * light * .55 * smoothstep(1., .55, radius), 1.);
}`

export class Dust {
  readonly world = new Scene()
  readonly #sharpness: IUniform<number> = {value: 1}

  constructor(uniforms: Record<'second' | 'focus', IUniform<number>>, centre: Vector3) {
    let last = 99
    const random = (): number => (last = (last * 16807) % 2147483647) / 2147483647
    const places = new Float32Array(motes * 3)
    const seeds = new Float32Array(motes)
    for (let mote = 0; mote < motes; mote++) {
      places.set([random(), random(), random()], mote * 3)
      seeds[mote] = random()
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(places, 3))
    geometry.setAttribute('seed', new BufferAttribute(seeds, 1))
    const points = new Points(
      geometry,
      new ShaderMaterial({
        uniforms: {second: uniforms.second, focus: uniforms.focus, sharpness: this.#sharpness, centre: {value: centre}},
        vertexShader: float,
        fragmentShader: shine,
        transparent: true,
        depthTest: false,
        blending: AdditiveBlending
      })
    )
    points.frustumCulled = false
    this.world.add(points)
  }

  sharpen(heightInPixels: number): void {
    this.#sharpness.value = heightInPixels / 900
  }
}
