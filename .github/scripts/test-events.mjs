export default async function* testEvents(source) {
  for await (const {type, data} of source) {
    if (type === 'test:start' || type === 'test:pass' || type === 'test:fail') {
      yield `${JSON.stringify({
        type,
        file: data.file,
        line: data.line,
        name: data.name,
        nesting: data.nesting,
        suite: data.details?.type === 'suite',
        skipped: Boolean(data.skip || data.todo),
        error: data.details?.error ? String(data.details.error.cause ?? data.details.error) : undefined
      })}\n`
    } else if (type === 'test:stderr') {
      yield `${JSON.stringify({type, file: data.file, message: data.message})}\n`
    }
  }
}
