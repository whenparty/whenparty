import {expect, test as base, type BrowserContext} from '@playwright/test'

const violations = new WeakMap<BrowserContext, string[]>()

export const watchCsp = async (context: BrowserContext): Promise<BrowserContext> => {
  const found: string[] = []
  violations.set(context, found)
  await context.exposeBinding('reportCspViolation', ({page}, text: string) => {
    found.push(`${page.url()}: ${text}`)
  })
  await context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', event => {
      ;(window as unknown as {reportCspViolation: (text: string) => void}).reportCspViolation(
        `${event.effectiveDirective} blocked ${event.blockedURI || 'inline'}`
      )
    })
  })
  return context
}

export const expectNoCspViolation = (context: BrowserContext): void => {
  expect(violations.get(context) ?? [], 'violations of the Content-Security-Policy').toEqual([])
}

export const test = base.extend({
  context: async ({context}, use) => {
    await watchCsp(context)
    await use(context)
    expectNoCspViolation(context)
  }
})
