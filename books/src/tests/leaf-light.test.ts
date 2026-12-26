import assert from 'node:assert/strict'
import {test} from 'node:test'
import {ShaderLib} from 'three'
import {letLeavesThrough} from '../scripts/accordion/leaf-light.ts'

const {vertexShader, fragmentShader} = ShaderLib.lambert

test('an accordion does not open after an update of three.js: its shader takes the light of the leaves and the blur', () => {
  const lit = letLeavesThrough({vertexShader, fragmentShader})
  assert.match(lit.vertexShader, /#include <common>\nvarying vec3 vWorld;[^]*#include <project_vertex>\nvWorld = /)
  assert.match(
    lit.fragmentShader,
    /uniform sampler2D leaves;[^]*diffuseColor \*= texture2D\(map, vMapUv, [^]*getDirectionalLightInfo\( directionalLight, directLight \);\ndirectLight\.color \*= leafLight\(vWorld\);/
  )
  const parts = [lit.vertexShader, lit.fragmentShader].map(shader => shader.match(/#include <(common|project_vertex)>/g))
  assert.deepEqual(parts, [['#include <common>', '#include <project_vertex>'], ['#include <common>']])
})

test('an accordion does not open after an update of three.js: a shader without a place for the light says so', () => {
  const moved = fragmentShader.replace('#include <lights_fragment_begin>', '')
  assert.throws(() => letLeavesThrough({vertexShader, fragmentShader: moved}), /three\.js has no #include <lights_fragment_begin>/)
})
