export const clamp = (value: number, low = 0, high = 1): number => Math.min(high, Math.max(low, value))
export const mix = (from: number, to: number, share: number): number => from + (to - from) * share
export const smooth = (share: number): number => share * share * (3 - 2 * share)
