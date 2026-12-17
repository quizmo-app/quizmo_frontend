import type { Leaderboard } from '../../domain/Leaderboard'
import { gapAbove } from '../../domain/rankingQueries'
import { formatPoints, formatRank } from '../format'
import { MoveBadge } from './MoveBadge'

/** Ligne de l'étudiant mise en évidence : rang, score et écart avec le rang au-dessus (étape 5). */
export function MyPosition({ leaderboard, move }: { leaderboard: Leaderboard; move: number | undefined }) {
  const me = leaderboard.me
  if (!me) return null
  const tied = leaderboard.top.some((row) => !row.isMe && row.rank === me.rank)
  const gap = gapAbove(leaderboard)

  let gapText: string | null = null
  if (gap?.kind === 'leader') gapText = leaderboard.finished ? 'Vous remportez le quiz.' : 'Vous êtes en tête.'
  else if (gap?.kind === 'behind') gapText = `${formatPoints(gap.points)} derrière le rang au-dessus.`
  else if (gap?.kind === 'toTop')
    gapText =
      gap.points === 0
        ? 'À égalité avec la 10e ligne du classement.'
        : `${formatPoints(gap.points)} pour rattraper la 10e ligne du classement.`

  return (
    <section
      aria-label="Votre position"
      className="rounded-lg border-2 border-brand bg-surface-200 p-(--space-5) shadow-podium"
    >
      <div className="flex items-start justify-between gap-(--space-3)">
        <span className="typo-label text-brand">Votre position · {me.pseudo}</span>
        <MoveBadge move={move} />
      </div>
      <div className="mt-(--space-2) flex flex-wrap items-baseline gap-x-(--space-4) gap-y-(--space-1)">
        <span className="typo-display-xl text-ink tabular-nums">{formatRank(me.rank)}</span>
        {tied && <span className="typo-label text-ink-muted">ex aequo</span>}
        <span className="ml-auto typo-h2 text-ink tabular-nums">{formatPoints(me.score)}</span>
      </div>
      {gapText && <p className="mt-(--space-2) typo-body-small text-ink-muted">{gapText}</p>}
    </section>
  )
}
