import {ShaderChunk} from 'three'

export type Shader = {vertexShader: string; fragmentShader: string}

const directLight = 'getDirectionalLightInfo( directionalLight, directLight );'

const leafLight = `#include <common>
varying vec3 vWorld;
uniform sampler2D leaves;
uniform float second, focus, confusion;
uniform vec3 leavesAcross, leavesUp;
float leafLight(vec3 world) {
  vec2 place = vec2(dot(world, leavesAcross), dot(world, leavesUp)) / 7.5;
  float near = texture2D(leaves, place + .012 * vec2(sin(second * .7), cos(second * .53)), 1.5).r;
  float far = texture2D(leaves, place * .71 + vec2(.37, .11) + .016 * vec2(cos(second * .43), sin(second * .61)), 2.).r;
  return .1 + .9 * smoothstep(.12, .95, near * mix(.55, 1., far));
}`

const blurredMap = `float blur = confusion * abs(1. / focus - 1. / vViewPosition.z);
diffuseColor *= texture2D(map, vMapUv, clamp(log2(max(blur, 1.)), 0., 6.));`

const change = (text: string, place: string, changed: string): string => {
  if (!text.includes(place)) throw new Error(`This version of three.js has no ${place}`)
  return text.replace(place, () => changed)
}

export const letLeavesThrough = ({vertexShader, fragmentShader}: Shader): Shader => {
  const lights = change(ShaderChunk.lights_fragment_begin, directLight, `${directLight}\ndirectLight.color *= leafLight(vWorld);`)
  const placed = change(vertexShader, '#include <common>', '#include <common>\nvarying vec3 vWorld;')
  const blurred = change(change(fragmentShader, '#include <common>', leafLight), '#include <map_fragment>', blurredMap)
  return {
    vertexShader: change(
      placed,
      '#include <project_vertex>',
      '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.)).xyz;'
    ),
    fragmentShader: change(blurred, '#include <lights_fragment_begin>', lights)
  }
}
