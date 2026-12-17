/** Couleur et lettre de chaque choix : la lettre suffit à les distinguer sans la couleur. */
export const CHOICE_STYLES = [
  'bg-brand text-brand-ink',
  'bg-accent text-accent-ink',
  'bg-success text-success-ink',
  'bg-danger text-danger-ink',
]

export function choiceLetter(index: number): string {
  return String.fromCharCode(65 + index)
}

export function choiceStyle(index: number): string {
  return CHOICE_STYLES[index % CHOICE_STYLES.length]
}
