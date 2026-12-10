import type { Leaderboard } from '../../domain/Leaderboard'
import { podium, type PodiumStep } from '../../domain/rankingQueries'
import { formatPoints } from '../format'

const STEP_STYLE: Record<number, { bar: string; height: string }> = {
  1: { bar: 'bg-podium-gold', height: 'h-36' },
  2: { bar: 'bg-podium-silver', height: 'h-28' },
  3: { bar: 'bg-podium-bronze', height: 'h-20' },
}

/**
 * Podium de fin de séance (RC-06) : marches dans l'ordre 2, 1, 3 ; les ex aequo partagent une marche.
 * La montée des marches est la seule animation prolongée permise par la charte.
 */
export function Podium({ leaderboard }: { leaderboard: Leaderboard }) {
  const steps = podium(leaderboard)
  if (steps.length === 0) return null
  const order = [2, 1, 3]
    .map((rank) => steps.find((step) => step.rank === rank))
    .filter((step): step is PodiumStep => step !== undefined)

  return (
    <section aria-labelledby="podium-title">
      <h2 id="podium-title" className="sr-only">
        Podium
      </h2>
      <ol className="grid grid-cols-3 items-end gap-(--space-2)">
        {order.map((step, index) => {
          const style = STEP_STYLE[step.rank]
          return (
            <li key={step.rank} className="flex min-w-0 flex-col items-center gap-(--space-2)">
              <div className="flex w-full min-w-0 flex-col items-center text-center">
                {step.rows.map((row) => (
                  <span
                    key={row.pseudo}
                    className={`w-full truncate typo-button ${row.isMe ? 'text-brand' : 'text-ink'}`}
                  >
                    {row.pseudo}
                    {row.isMe && <span className="sr-only"> (vous)</span>}
                  </span>
                ))}
                <span className="typo-body-small text-ink-muted tabular-nums">{formatPoints(step.rows[0].score)}</span>
              </div>
              <div
                className={`flex w-full origin-bottom animate-podium-grow items-start justify-center rounded-t-md pt-(--space-2) ${style.bar} ${style.height}`}
                style={{ animationDelay: `${index * 150}ms` }}
              >
                <span className="typo-display-lg text-stage-card-ink">{step.rank}</span>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
