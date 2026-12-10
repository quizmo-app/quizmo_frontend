/**
 * Montée ou descente depuis la dernière clôture de question (étape 7 du CU3.4).
 * Triangle + nombre de places : la couleur n'est jamais le seul indice (charte, vision des couleurs).
 */
export function MoveBadge({ move }: { move: number | undefined }) {
  if (!move) return <span className="w-10" aria-hidden="true" />
  const up = move > 0
  const places = Math.abs(move)
  return (
    <span
      className={`inline-flex w-10 items-center justify-end gap-(--space-1) typo-label ${up ? 'text-success' : 'text-danger'}`}
      aria-label={`${up ? 'Monte' : 'Descend'} de ${places} place${places > 1 ? 's' : ''}`}
      title={`${up ? 'Monte' : 'Descend'} de ${places} place${places > 1 ? 's' : ''}`}
    >
      <svg viewBox="0 0 10 10" className={`size-2.5 ${up ? '' : 'rotate-180'}`} aria-hidden="true">
        <path d="M5 1 9.5 9h-9z" fill="currentColor" />
      </svg>
      {places}
    </span>
  )
}
