import {execFileSync, spawnSync} from 'node:child_process'
import {readFileSync, rmSync} from 'node:fs'
import {basename, dirname, relative, resolve} from 'node:path'

const base = process.argv[2]
const reporter = resolve(import.meta.dirname, 'test-events.mjs')
const root = process.cwd()
const git = (...args) => execFileSync('git', args, {encoding: 'utf8', maxBuffer: 1 << 28})
const lines = text => text.split('\n').filter(Boolean)

const isTestFile = path => /\.test\.(ts|mjs)$/.test(path)
const isNodeTestFile = path => isTestFile(path) && !path.endsWith('.browser.test.ts')
const isTestHelper = path => !isTestFile(path) && path.split('/').slice(0, -1).includes('tests')
const isInstallFile = path => /(^|\/)(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml)$/.test(path)

const changes = lines(git('diff', '--name-status', '--find-renames', base, 'HEAD', '--', 'games'))
  .map(line => {
    const [status, ...paths] = line.split('\t')
    return {
      before: status.startsWith('A') ? undefined : paths[0],
      after: status.startsWith('D') ? undefined : paths.at(-1)
    }
  })
  .filter(({before, after}) => !isInstallFile(after ?? before))

const pathBefore = new Map(changes.filter(change => change.after).map(change => [change.after, change.before]))
const beforeOf = file => (pathBefore.has(file) ? pathBefore.get(file) : file)

const testFiles = new Set(changes.map(change => change.after).filter(path => path && isNodeTestFile(path)))
for (const helper of changes.map(change => change.after).filter(path => path && isTestHelper(path))) {
  const folder = dirname(helper)
  for (const file of lines(git('ls-files', folder))) {
    if (dirname(file) === folder && isNodeTestFile(file) && readFileSync(file, 'utf8').includes(`./${basename(helper)}'`)) {
      testFiles.add(file)
    }
  }
}

const addedLines = file => {
  const before = beforeOf(file)
  if (!before) return () => true
  const ranges = lines(git('diff', '-U0', `${base}:${before}`, `HEAD:${file}`))
    .filter(line => line.startsWith('@@'))
    .map(line => line.split(' ')[2].slice(1).split(','))
    .map(([start, count = '1']) => [Number(start), Number(start) + Number(count) - 1])
  return (from, to) => ranges.some(([start, end]) => start <= end && start <= to && end >= from)
}

const firstLine = text => text.trim().split('\n')[0].replaceAll(`${root}/`, '')

const deadline = Date.now() + 5 * 60 * 1000

const run = files => {
  const {stdout, error} = spawnSync(
    process.execPath,
    ['--test', `--test-reporter=${reporter}`, '--test-reporter-destination=stdout', '--test-timeout=10000', '--test-force-exit', ...files],
    {encoding: 'utf8', maxBuffer: 1 << 28, timeout: Math.max(deadline - Date.now(), 1)}
  )
  if (error) throw error
  const stacks = new Map()
  const starts = new Map()
  const stderr = new Map()
  const tests = []
  const unloaded = []
  for (const event of lines(stdout)
    .filter(line => line.startsWith('{'))
    .map(line => JSON.parse(line))) {
    const file = relative(root, event.file ?? '')
    if (event.type === 'test:stderr') {
      stderr.set(file, (stderr.get(file) ?? '') + event.message)
    } else if (event.type === 'test:start') {
      const stack = stacks.get(file) ?? []
      stack.length = event.nesting
      stack.push(event.name)
      stacks.set(file, stack)
      starts.set(file, [...(starts.get(file) ?? []), event.line])
    } else if (event.nesting === 0 && resolve(event.name) === event.file) {
      if (event.type === 'test:fail') unloaded.push(file)
    } else if (!event.suite) {
      tests.push({
        file,
        line: event.line,
        name: [...stacks.get(file).slice(0, event.nesting), event.name].join(' › '),
        result: event.type === 'test:fail' ? `fails: ${firstLine(event.error ?? '')}` : event.skipped ? 'skipped' : 'passes'
      })
    }
  }
  const loadError = file =>
    firstLine(
      (stderr.get(file) ?? '')
        .split('\n')
        .filter(line => /^\w*(Error|Exception)\b/.test(line))
        .join('\n') || 'no error in its output'
    )
  return {tests, starts, unloaded: unloaded.map(file => ({file, result: `fails outside its tests: ${loadError(file)}`}))}
}

const testNames = {}
let results = {tests: [], starts: new Map(), unloaded: []}
if (testFiles.size > 0) {
  const atHead = changes.filter(({after}) => after)
  const onlyAtBase = changes.filter(({before, after}) => before && before !== after)
  try {
    for (const {after, before} of atHead) if (after !== before) rmSync(after)
    const restored = changes.map(change => change.before).filter(Boolean)
    if (restored.length > 0) git('checkout', base, '--', ...restored)
    const filesBefore = [...testFiles].map(beforeOf).filter(Boolean)
    const fileAfter = new Map([...testFiles].map(file => [beforeOf(file), file]))
    if (filesBefore.length > 0) {
      for (const {file, name} of run(filesBefore).tests) testNames[`${fileAfter.get(file)} ${name}`] = true
    }
    const tests = atHead.map(change => change.after).filter(path => isTestFile(path) || isTestHelper(path))
    for (const {before, after} of atHead) if (before && before !== after && tests.includes(after)) rmSync(before)
    if (tests.length > 0) git('checkout', 'HEAD', '--', ...tests)
    results = run([...testFiles])
  } finally {
    for (const {before} of onlyAtBase) rmSync(before, {force: true})
    if (atHead.length > 0) git('checkout', 'HEAD', '--', ...atHead.map(change => change.after))
  }
}

const changedLines = new Map([...testFiles].map(file => [file, addedLines(file)]))
const changedTests = results.tests.filter(({file, line, name}) => {
  const later = (results.starts.get(file) ?? []).filter(start => start > line)
  const end = later.length > 0 ? Math.min(...later) - 1 : Infinity
  return !testNames[`${file} ${name}`] || changedLines.get(file)(line, end)
})

const cell = text => text.replaceAll('|', '\\|').replaceAll('`', "'")
const rows = []
for (const test of [
  ...changedTests.filter(test => test.result === 'passes'),
  ...results.unloaded,
  ...changedTests.filter(test => test.result !== 'passes')
]) {
  const row = rows.find(({file, line, result}) => file === test.file && line === test.line && result === test.result)
  if (row) row.names.push(test.name)
  else rows.push({...test, names: test.name ? [test.name] : []})
}

console.log('## Added and changed tests in Node on the code of the base')
console.log()
if (rows.length === 0) {
  console.log('No added or changed tests in Node.')
} else {
  console.log('| Test | On the base |')
  console.log('| --- | --- |')
  for (const {file, line, names, result} of rows) {
    const tests = names.length > 1 ? `${names.length} tests: ${names.join('; ')}` : names.join('')
    console.log(`| \`${file}${line ? `:${line}` : ''}\`${tests ? ` ${cell(tests)}` : ''} | ${cell(result)} |`)
  }
}
