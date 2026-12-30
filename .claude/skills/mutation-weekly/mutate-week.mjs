import {execFileSync, spawnSync} from 'node:child_process'
import {cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {basename, dirname, join, resolve} from 'node:path'

const longestPackageRunMs = 60 * 60_000
const kept = resolve(process.argv[2])
const next = `${kept}-next`

const readJson = (path, missing) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : missing)
const resultsIn = path => readJson(path, {files: {}}).files
const git = (...args) => execFileSync('git', args, {encoding: 'utf8'}).split('\n').filter(Boolean)
const oneLine = text => text.replaceAll(/\s+/g, ' ').slice(0, 120)

const isTest = file => /\.test\.(ts|mjs)$/.test(file)
const isInTests = file => file.includes('/tests/')
const isCode = file => /\.(ts|mjs)$/.test(file) && !isTest(file) && !isInTests(file)
const isReadByTests = file => isInTests(file) && !isTest(file) && !basename(file).startsWith('browser-')

const packagesWithTestsInNode = () => {
  const tests = git('ls-files', '*/src/*.test.ts', '*/src/*.test.mjs').filter(file => !file.includes('.browser.'))
  return [...new Set(tests.map(file => file.slice(0, file.indexOf('/src/'))))]
}

const changedFiles = (folder, base) => {
  const isNewFolder = path => spawnSync('git', ['cat-file', '-e', `${base}:${dirname(path)}`]).status !== 0
  return git('diff', '--name-status', '-M', base, 'HEAD')
    .map(line => line.split('\t'))
    .filter(([status, path]) => status !== 'A' || !isNewFolder(path))
    .flatMap(([, ...paths]) => paths)
    .filter(path => path.startsWith(`${folder}/src/`))
    .map(path => path.slice(folder.length + 1))
}

const replacedText = (lines, {start, end}) => {
  const replaced = lines.slice(start.line - 1, end.line)
  replaced.push(replaced.pop().slice(0, end.column - 1))
  replaced.unshift(replaced.shift().slice(start.column - 1))
  return replaced.join('\n')
}

const uncaughtFaults = store =>
  Object.entries(resultsIn(store)).flatMap(([file, {source, mutants}]) => {
    const lines = source.split('\n')
    return mutants
      .filter(({status}) => status === 'Survived' || status === 'NoCoverage')
      .map(({location, mutatorName, replacement}) => {
        const {line, column} = location.start
        const replaced = replacedText(lines, location)
        return {
          file,
          place: `${file}:${line}:${column}`,
          what: `${mutatorName}: ${oneLine(replaced)} => ${oneLine(replacement)}`,
          key: [file, lines[line - 1].trim(), mutatorName, replaced, replacement].join('\n')
        }
      })
  })

const newFaults = (before, after) => {
  const known = before.map(({key}) => key)
  return after.filter(({key}) => {
    const index = known.indexOf(key)
    if (index !== -1) {
      known.splice(index, 1)
    }
    return index === -1
  })
}

const checkPackage = folder => {
  const name = folder.replaceAll('/', '-')
  const store = join(next, `${name}.json`)
  const lastRun = readJson(join(kept, `${name}.last-run.json`), null)
  const saveRun = unfinished => writeFileSync(join(next, `${name}.last-run.json`), JSON.stringify({commit: head, unfinished}))
  if (!lastRun) {
    saveRun([])
    return [`${folder}: recorded, the next run checks what changes from now on`]
  }
  const changed = changedFiles(folder, lastRun.commit)
  const toCheck =
    changed.length === 0 ? lastRun.unfinished : [...changed.filter(isCode), ...lastRun.unfinished, ...Object.keys(resultsIn(store))]
  const files = [...new Set(toCheck)].filter(file => existsSync(join(folder, file)))
  if (files.length === 0) {
    saveRun([])
    return []
  }
  const args = ['mutate', folder, '--mutate', files.join(','), '--incrementalFile', store]
  const force = changed.some(isReadByTests) ? ['--force'] : []
  const {status, error} = spawnSync('pnpm', [...args, ...force], {timeout: longestPackageRunMs, stdio: 'ignore'})
  const end = status === 0 ? 'checked' : error?.code === 'ETIMEDOUT' ? 'stopped after an hour' : 'failed'
  if (end !== 'failed') {
    saveRun(end === 'checked' ? [] : files)
  }
  const faults = newFaults(uncaughtFaults(join(kept, `${name}.json`)), uncaughtFaults(store))
  return [`${folder}: ${end}, ${files.join(', ')}`, ...faults.map(({place, what}) => `  ${folder}/${place} ${what}`)]
}

mkdirSync(kept, {recursive: true})
rmSync(next, {recursive: true, force: true})
cpSync(kept, next, {recursive: true})
const [head] = git('rev-parse', 'HEAD')
const report = packagesWithTestsInNode().flatMap(checkPackage)
console.log(report.join('\n') || 'Nothing changed')
