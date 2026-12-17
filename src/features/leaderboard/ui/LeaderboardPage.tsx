import type { ReactNode } from 'react'
import { useParams } from 'react-router'
import { Button } from '@/shared/ui/Button'
import { Notice } from '@/shared/ui/Notice'
import { Spinner } from '@/shared/ui/Spinner'
import { useLeaderboard } from '../application/useLeaderboard'
import type { LeaderboardRepository, ParticipantTokenStore } from '../domain/LeaderboardRepository'
import { MyPosition } from './components/MyPosition'
import { Podium } from './components/Podium'
import { RankingList } from './components/RankingList'

/**
 * CU3.4 Consulter le classement (QM-40) : écran de l'étudiant, pensé pour le téléphone.
 * Thème « Session live » (sombre), comme tout ce qui se passe pendant la séance.
 */
export function LeaderboardPage({
  repository,
  tokens,
  footer,
}: {
  repository: LeaderboardRepository
  tokens: ParticipantTokenStore
  /** Emplacement optionnel (scénarios de démonstration en mode mock) ; `reload` relit le jeton et recharge. */
  footer?: (reload: () => void) => ReactNode
}) {
  const { sessionId = '' } = useParams()
  const { view, retry } = useLeaderboard(repository, tokens, sessionId)
  const finished = view.status === 'ready' && view.leaderboard.finished

  return (
    <div data-theme="live" className="min-h-dvh w-full bg-surface-100 text-ink">
      <main className="mx-auto flex w-full max-w-lg flex-col gap-(--space-5) px-(--space-4) py-(--space-6)">
        <header>
          <span className="typo-label text-accent">{finished ? '3. Podium' : '2. Répondre'}</span>
          <h1 className="mt-(--space-2) typo-display-lg text-ink">{finished ? 'Classement final' : 'Classement'}</h1>
        </header>

        {view.status === 'loading' && (
          <div className="flex flex-col items-center gap-(--space-3) py-(--space-7)">
            <Spinner className="size-10 text-brand" label="Chargement du classement" />
            <p className="typo-body text-ink-muted">Chargement du classement…</p>
          </div>
        )}

        {view.status === 'refused' && (
          <div role="alert" className="rounded-lg border border-border bg-surface-200 p-(--space-6) text-center">
            <span className="typo-label text-danger">Classement indisponible</span>
            <p className="mt-(--space-3) typo-body text-ink">{view.error.message}</p>
          </div>
        )}

        {view.status === 'offline' && (
          <Notice
            tone="danger"
            title="Connexion perdue"
            action={
              <Button size="sm" variant="secondary" onClick={retry}>
                Réessayer
              </Button>
            }
          >
            Le classement se chargera dès le retour du réseau.
          </Notice>
        )}

        {view.status === 'ready' && (
          <>
            {view.lost && (
              <Notice
                tone="danger"
                title="Connexion perdue"
                action={
                  <Button size="sm" variant="secondary" onClick={retry}>
                    Réessayer
                  </Button>
                }
              >
                Le dernier classement reçu reste affiché. Il sera rechargé dès le retour du réseau.
              </Notice>
            )}

            {view.leaderboard.waiting ? (
              <div className="flex flex-col items-center gap-(--space-4) rounded-lg border border-border bg-surface-200 p-(--space-6) text-center">
                <Spinner className="size-8 text-accent" label="En attente de la première question" />
                <p className="typo-h2 text-ink">Le classement s’affichera après la première question.</p>
                <p className="typo-body-small text-ink-muted">Restez sur cette page : elle se met à jour toute seule.</p>
              </div>
            ) : (
              <>
                {finished && <Podium leaderboard={view.leaderboard} />}
                <MyPosition
                  leaderboard={view.leaderboard}
                  move={view.leaderboard.me ? view.moves.get(view.leaderboard.me.pseudo) : undefined}
                />
                <div aria-live="polite">
                  <RankingList leaderboard={view.leaderboard} moves={view.moves} />
                </div>
                <p className="typo-body-small text-ink-muted">
                  {finished
                    ? 'La séance est terminée : ce classement est définitif.'
                    : 'Le classement se met à jour à chaque fin de question.'}
                </p>
              </>
            )}
          </>
        )}

        {footer?.(retry)}
      </main>
    </div>
  )
}
