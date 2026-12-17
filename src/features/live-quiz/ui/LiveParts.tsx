import type { ChoiceTally, LiveChoice, RankingLine } from '../domain/LiveSession'
import { choiceLetter, choiceStyle } from './choiceStyles'

/** Compte à rebours : chiffre et barre (le chiffre est annoncé aux lecteurs d'écran à chaque seconde). */
export function Countdown({ seconds, ratio, size = 'lg' }: { seconds: number; ratio: number; size?: 'lg' | 'md' }) {
  return (
    <div className="flex w-full flex-col items-center gap-(--space-2)">
      <span
        role="timer"
        aria-label={`${seconds} seconde${seconds > 1 ? 's' : ''} restante${seconds > 1 ? 's' : ''}`}
        className={`${size === 'lg' ? 'typo-display-xl' : 'typo-display-lg'} tabular-nums ${seconds <= 5 ? 'text-accent' : 'text-ink'}`}
      >
        {seconds}
      </span>
      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-300" aria-hidden="true">
        <div className="h-full rounded-full bg-brand transition-[width] duration-200 ease-linear" style={{ width: `${(1 - ratio) * 100}%` }} />
      </div>
    </div>
  )
}

export function ChoiceGrid({ choices }: { choices: LiveChoice[] }) {
  return (
    <ul className="grid w-full gap-(--space-3) sm:grid-cols-2">
      {choices.map((choice, index) => (
        <li key={choice.id} className={`flex items-center gap-(--space-3) rounded-md px-(--space-4) py-(--space-3) ${choiceStyle(index)}`}>
          <span className="typo-h2">{choiceLetter(index)}</span>
          <span className="typo-body font-bold">{choice.label}</span>
        </li>
      ))}
    </ul>
  )
}

/** Répartition des réponses, bonne réponse signalée par une coche et un libellé (RP-06). */
export function Distribution({ tallies, answers }: { tallies: ChoiceTally[]; answers: number }) {
  const max = Math.max(1, ...tallies.map((t) => t.count))
  return (
    <ul className="flex w-full flex-col gap-(--space-3)">
      {tallies.map((tally, index) => (
        <li key={tally.id} className="flex items-center gap-(--space-3)">
          <span className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full typo-h2 ${choiceStyle(index)}`}>
            {choiceLetter(index)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-(--space-2)">
              <span className={`truncate typo-body ${tally.correct ? 'font-bold text-success' : 'text-ink'}`}>
                {tally.label}
                {tally.correct && <span className="ml-(--space-2) typo-label">✓ Bonne réponse</span>}
              </span>
              <span className="typo-body-small tabular-nums text-ink-muted">
                {tally.count} · {answers > 0 ? Math.round((tally.count / answers) * 100) : 0} %
              </span>
            </div>
            <div className="mt-(--space-1) h-3 overflow-hidden rounded-full bg-surface-300" aria-hidden="true">
              <div
                className={`h-full rounded-full ${tally.correct ? 'bg-success' : 'bg-ink-muted'}`}
                style={{ width: `${(tally.count / max) * 100}%` }}
              />
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}

export function RankingList({ ranking, limit = 5 }: { ranking: RankingLine[]; limit?: number }) {
  if (ranking.length === 0) return <p className="typo-body-small text-ink-muted">Le classement s’affichera à la fin de la prochaine question.</p>
  return (
    <ol className="flex flex-col gap-(--space-2)">
      {ranking.slice(0, limit).map((line) => (
        <li key={`${line.rank}-${line.pseudo}`} className="flex items-center gap-(--space-3) rounded-sm bg-surface-300 px-(--space-3) py-(--space-2)">
          <span className="w-8 text-right typo-button tabular-nums text-ink-muted">{line.rank}</span>
          <span className="min-w-0 flex-1 truncate typo-body text-ink">{line.pseudo}</span>
          <span className="typo-button tabular-nums text-ink">{line.score}</span>
        </li>
      ))}
    </ol>
  )
}

const PODIUM_BAR = ['bg-podium-gold', 'bg-podium-silver', 'bg-podium-bronze']
const PODIUM_HEIGHT = ['h-40', 'h-28', 'h-20']

/** Podium final (RP-14) : 2e, 1er, 3e de gauche à droite ; ex aequo = même rang. */
export function Podium({ ranking }: { ranking: RankingLine[] }) {
  const top = ranking.slice(0, 3)
  const order = [top[1], top[0], top[2]]
  const slot = [1, 0, 2]
  return (
    <div className="flex items-end justify-center gap-(--space-4)" aria-label="Podium">
      {order.map((line, i) =>
        line ? (
          <div key={line.pseudo} className="flex w-36 flex-col items-center gap-(--space-2)">
            <span className="max-w-full truncate typo-h2 text-ink">{line.pseudo}</span>
            <span className="typo-body-small tabular-nums text-ink-muted">{line.score} pts</span>
            <div
              className={`flex w-full shrink-0 origin-bottom animate-podium-up items-start justify-center rounded-t-md pt-(--space-2) ${PODIUM_BAR[slot[i]]} ${PODIUM_HEIGHT[slot[i]]}`}
            >
              <span className="typo-display-lg text-stage-card-ink">{line.rank}</span>
            </div>
          </div>
        ) : (
          <div key={`vide-${i}`} className="w-36" />
        ),
      )}
    </div>
  )
}
