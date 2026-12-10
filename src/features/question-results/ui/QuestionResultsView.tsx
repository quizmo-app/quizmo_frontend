import { Badge } from '@/shared/ui/Badge'
import { Notice } from '@/shared/ui/Notice'
import { isSurveyResults, nonRespondentCount, type QuestionResults } from '../domain/QuestionResults'

/**
 * QM-21 — Vue anonymisée des résultats d'une question close (QCM, points à relier, réponse libre, sondage).
 * Aucun pseudo n'est affiché (RR-11).
 */
export function QuestionResultsView({ results }: { results: QuestionResults }) {
  const survey = isSurveyResults(results)
  const missingCount = nonRespondentCount(results)
  const formattedAvgTime =
    results.averageTimeSeconds !== null ? `${results.averageTimeSeconds.toLocaleString('fr-FR')} s` : null

  return (
    <div className="flex flex-col gap-(--space-5)">
      <div className="rounded-md border border-border bg-surface-200 p-(--space-5) shadow-card">
        <div className="flex flex-wrap items-center gap-(--space-2)">
          <Badge tone="brand">{results.type}</Badge>
          {survey && <Badge>Sondage</Badge>}
        </div>
        <h1 className="mt-(--space-3) typo-h2 text-ink">{results.statement}</h1>

        <dl className="mt-(--space-4) grid gap-(--space-3) sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Réponses reçues" value={`${results.responseCount}`} />
          <StatCard label="Sans réponse" value={`${missingCount}`} />
          {!survey && <StatCard label="Taux de réussite" value={`${results.successRate ?? 0} %`} />}
          {!survey && formattedAvgTime !== null && <StatCard label="Temps moyen (bonnes rép.)" value={formattedAvgTime} />}
        </dl>
      </div>

      {results.responseCount === 0 && (
        <Notice title="Aucune réponse">
          Aucun participant n’a répondu avant la clôture de cette question.
        </Notice>
      )}

      {results.optionDistribution && (
        <section className="rounded-md border border-border bg-surface-200 p-(--space-5) shadow-card" aria-label="Répartition des réponses QCM">
          <h2 className="typo-h2 text-ink">Répartition des choix</h2>
          <ul className="mt-(--space-4) flex flex-col gap-(--space-3)">
            {results.optionDistribution.map((option) => {
              const isCorrect = option.correct === true
              return (
                <li
                  key={option.optionId}
                  className={`rounded-sm border p-(--space-3) ${
                    isCorrect ? 'border-success bg-surface-100' : 'border-border bg-surface-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-(--space-2)">
                    <div className="flex flex-wrap items-center gap-(--space-2)">
                      <span className="typo-body font-semibold text-ink">{option.label}</span>
                      {isCorrect && <Badge tone="success">Bonne réponse</Badge>}
                    </div>
                    <span className="typo-body-small tabular-nums text-ink-muted">
                      {option.count} ({option.percentage} %)
                    </span>
                  </div>
                  <div className="mt-(--space-2) h-3 w-full overflow-hidden rounded-full bg-surface-200">
                    <div
                      className={`h-full rounded-full ${isCorrect ? 'bg-success' : 'bg-brand'}`}
                      style={{ width: `${Math.min(100, Math.max(0, option.percentage))}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {results.pairDistribution && (
        <section className="rounded-md border border-border bg-surface-200 p-(--space-5) shadow-card" aria-label="Répartition des paires à relier">
          <h2 className="typo-h2 text-ink">Réussite par paire</h2>
          <ul className="mt-(--space-4) flex flex-col gap-(--space-3)">
            {results.pairDistribution.map((pair) => (
              <li key={`${pair.left}-${pair.right}`} className="rounded-sm border border-border bg-surface-300 p-(--space-3)">
                <div className="flex flex-wrap items-center justify-between gap-(--space-2)">
                  <span className="typo-body font-semibold text-ink">
                    {pair.left} → {pair.right}
                  </span>
                  <span className="typo-body-small tabular-nums text-ink-muted">{pair.percentage} %</span>
                </div>
                <div className="mt-(--space-2) h-3 w-full overflow-hidden rounded-full bg-surface-200">
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{ width: `${Math.min(100, Math.max(0, pair.percentage))}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {results.openDistribution && (
        <section className="rounded-md border border-border bg-surface-200 p-(--space-5) shadow-card" aria-label="Répartition des réponses libres">
          <h2 className="typo-h2 text-ink">Réponses proposées</h2>
          <ul className="mt-(--space-4) flex flex-col gap-(--space-3)">
            {results.openDistribution.map((entry) => {
              const isCorrect = entry.correct === true
              return (
                <li
                  key={entry.answer}
                  className={`rounded-sm border p-(--space-3) ${
                    isCorrect ? 'border-success bg-surface-100' : 'border-border bg-surface-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-(--space-2)">
                    <div className="flex flex-wrap items-center gap-(--space-2)">
                      <span className="typo-body font-semibold text-ink">{entry.answer}</span>
                      {isCorrect && <Badge tone="success">Acceptée</Badge>}
                    </div>
                    <span className="typo-body-small tabular-nums text-ink-muted">
                      {entry.count} ({entry.percentage} %)
                    </span>
                  </div>
                  <div className="mt-(--space-2) h-3 w-full overflow-hidden rounded-full bg-surface-200">
                    <div
                      className={`h-full rounded-full ${isCorrect ? 'bg-success' : 'bg-brand'}`}
                      style={{ width: `${Math.min(100, Math.max(0, entry.percentage))}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-sm border border-border bg-surface-300 px-(--space-4) py-(--space-3)">
      <dt className="typo-label text-ink-muted">{label}</dt>
      <dd className="mt-(--space-1) typo-h2 tabular-nums text-ink">{value}</dd>
    </div>
  )
}
