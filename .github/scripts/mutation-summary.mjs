import {existsSync, readFileSync} from 'node:fs'

const reports = process.argv.slice(2).filter(path => existsSync(path))
const survivors = reports.flatMap(path => {
  const folder = path.replace(/\/stryker-report\/mutation\.json$/, '')
  const {files} = JSON.parse(readFileSync(path, 'utf8'))
  return Object.entries(files).flatMap(([file, {mutants}]) =>
    mutants
      .filter(mutant => mutant.status === 'Survived' || mutant.status === 'NoCoverage')
      .map(
        mutant =>
          `| \`${folder}/${file}:${mutant.location.start.line}\` | ${mutant.status} | ${mutant.mutatorName} | ${(mutant.replacement ?? '').replaceAll('|', '\\|').replaceAll('`', "'").replaceAll('\n', ' ')} |`
      )
  )
})

console.log('## Faults that no test caught')
console.log()
if (reports.length === 0) {
  console.log('No changed code to mutate.')
} else if (survivors.length === 0) {
  console.log('Every fault in the changed lines was caught.')
} else {
  console.log('| Where | Status | Fault | Replacement |')
  console.log('| --- | --- | --- | --- |')
  for (const line of survivors) console.log(line)
}
