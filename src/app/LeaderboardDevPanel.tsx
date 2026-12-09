import { useNavigate } from 'react-router'
import { paths } from '@/shared/routing/paths'
import { Button } from '@/shared/ui/Button'
import type { DevTools } from './di/container'

/**
 * Mode mock uniquement : choisit l'étudiant qui consulte le classement (CU3.4), en attendant
 * l'écran « Rejoindre la séance » (CU2.3) qui déposera le vrai jeton participant.
 */
export function LeaderboardDevPanel({ devTools, onChanged }: { devTools: DevTools; onChanged: () => void }) {
  const navigate = useNavigate()
  const { leaderboard } = devTools

  return (
    <section
      className="rounded-md border border-dashed border-border bg-surface-300 p-(--space-4)"
      aria-label="Scénarios de démonstration du classement"
    >
      <h2 className="typo-label text-ink-muted">Mode démonstration · qui consulte ?</h2>
      <div className="mt-(--space-3) flex flex-wrap gap-(--space-2)">
        {leaderboard.scenarios.map((scenario) => (
          <Button
            key={scenario.label}
            size="sm"
            variant="secondary"
            title={scenario.description}
            onClick={() => {
              leaderboard.apply(scenario)
              navigate(paths.sessionLeaderboard(scenario.sessionId))
              onChanged()
            }}
          >
            {scenario.label}
          </Button>
        ))}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            leaderboard.restart()
            onChanged()
          }}
        >
          Rejouer la séance
        </Button>
      </div>
      <p className="mt-(--space-3) typo-body-small text-ink-muted">
        Séance simulée de 12 joueurs et 3 questions : la question 1 se ferme 6 s après la première consultation, puis
        une question toutes les 10 s. Coupez le réseau dans les outils du navigateur pour simuler une coupure.
      </p>
    </section>
  )
}
