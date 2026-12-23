const reduced = matchMedia('(prefers-reduced-motion: reduce)')

export const isCalm = (): boolean => reduced.matches
