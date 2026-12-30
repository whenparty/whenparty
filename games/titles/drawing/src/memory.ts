let storage: Storage | undefined

export const setMemory = (window: Window): void => {
  try {
    storage = window.localStorage
  } catch {
    storage = undefined
  }
}

export const recall = (key: string): string | null => {
  try {
    return storage?.getItem(`drawing:${key}`) ?? null
  } catch {
    return null
  }
}

export const remember = (key: string, value: string): void => {
  try {
    storage?.setItem(`drawing:${key}`, value)
  } catch {
    return
  }
}
