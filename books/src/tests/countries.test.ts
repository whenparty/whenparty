import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'

const closedIn = (text: string, country: RegExp): string[] => [...text.matchAll(country)].map(([, code]) => code!).sort()

test('a viewer gets a film in a country where its licence forbids it: nginx and the rule of Cloudflare close the same countries', () => {
  const nginx = closedIn(readFileSync('nginx.conf', 'utf8'), /^ {4}([A-Z][A-Z0-9]) 1;$/gm)
  const cloudflare = closedIn(readFileSync('docs/film-countries.md', 'utf8'), /"([A-Z][A-Z0-9])"/g)
  assert.ok(nginx.length > 30)
  assert.deepEqual(nginx, cloudflare)
})
