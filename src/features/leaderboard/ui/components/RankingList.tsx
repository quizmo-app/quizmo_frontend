import type { Leaderboard, RankingRow } from '../../domain/Leaderboard'
import { isMeInTop } from '../../domain/rankingQueries'
import { formatPoints } from '../format'
import { MoveBadge } from './MoveBadge'

const RANK_INK: Record<number, string> = {
  1: 'text-podium-gold',
  2: 'text-podium-silver',
  3: 'text-podium-bronze',
}

/**
 * Top 10 (rang, pseudo, score), puis la ligne de l'étudiant s'il n'y figure pas (RC-01, RC-03).
 * Seuls le rang, le pseudo et le score sont montrés, jamais les réponses des autres.
 */
export function RankingList({ leaderboard, moves }: { leaderboard: Leaderboard; moves: Map<string, number> }) {
  const meOutside = leaderboard.me && !isMeInTop(leaderboard) ? leaderboard.me : null
  return (
    <section aria-labelledby="ranking-title">
      <h2 id="ranking-title" className="typo-label text-ink-muted">
        Top {leaderboard.top.length}
      </h2>
      <ol className="mt-(--space-3) flex flex-col gap-(--space-2)">
        {leaderboard.top.map((row) => (
          <Row key={row.pseudo} row={row} move={moves.get(row.pseudo)} />
        ))}
      </ol>
      {meOutside && (
        <>
          <div className="my-(--space-2) flex justify-center gap-(--space-1)" aria-hidden="true">
            {[0, 1, 2].map((dot) => (
              <span key={dot} className="size-1.5 rounded-full bg-ink-muted" />
            ))}
          </div>
          <ol aria-label="Votre position" className="flex flex-col">
            <Row row={meOutside} move={moves.get(meOutside.pseudo)} />
          </ol>
        </>
      )}
    </section>
  )
}

function Row({ row, move }: { row: RankingRow; move: number | undefined }) {
  return (
    <li
      aria-current={row.isMe ? 'true' : undefined}
      className={`flex items-center gap-(--space-3) rounded-md border-2 px-(--space-4) py-(--space-3) ${
        row.isMe ? 'border-brand bg-brand/15' : 'border-transparent bg-surface-200'
      }`}
    >
      <span className={`w-9 shrink-0 text-right typo-h2 tabular-nums ${RANK_INK[row.rank] ?? 'text-ink-muted'}`}>
        {row.rank}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-(--space-2)">
        <span className="truncate typo-button text-ink">{row.pseudo}</span>
        {row.isMe && (
          <span className="shrink-0 rounded-full bg-brand px-(--space-2) py-0.5 typo-label text-brand-ink">Vous</span>
        )}
      </span>
      <MoveBadge move={move} />
      <span className="w-20 shrink-0 text-right typo-button tabular-nums text-ink">{formatPoints(row.score)}</span>
    </li>
  )
}
