import { useParams } from 'react-router'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Wordmark } from '@/shared/ui/Wordmark'
import { useLiveAnswer } from '../../application/useLiveAnswer'
import { elapsedRatio, secondsLeft } from '../../domain/countdown'
import type { ParticipantTokenStore, StudentLiveGateway } from '../../domain/LiveSessionGateway'
import { canAnswer, type PlayState } from '../../domain/playMachine'
import { choiceLetter, choiceStyle } from '../choiceStyles'
import { Countdown, Podium } from '../LiveParts'
import { useNow } from '../useNow'

const CLOSED_MESSAGES = {
  unauthenticated: 'Votre accès à la séance n’est plus valide. Rejoignez-la de nouveau avec le code donné par l’enseignant.',
  forbidden: 'Votre accès à la séance n’est plus valide. Rejoignez-la de nouveau avec le code donné par l’enseignant.',
  'not-found': 'Cette séance est introuvable ou terminée. Vérifiez le lien donné par l’enseignant.',
  ended: 'La séance est terminée.',
} as const

/**
 * QM-19, écran étudiant (smartphone) : route `/seance/:sessionId/jouer`. Le jeton participant est
 * lu dans le navigateur (déposé par le futur écran « Rejoindre la séance », CU2.3).
 */
export function PlayPage({ gateway, tokens }: { gateway: StudentLiveGateway; tokens: ParticipantTokenStore }) {
  const { sessionId = '' } = useParams()
  const token = tokens.get(sessionId)
  const live = useLiveAnswer(gateway, sessionId, token)
  const { state } = live

  return (
    <div data-theme="live" className="flex min-h-dvh flex-col bg-surface-100 text-ink">
      <header className="flex items-center justify-between gap-(--space-3) px-(--space-4) py-(--space-3)">
        <Wordmark />
        <div className="flex items-center gap-(--space-2)">
          {state.connection.status === 'reconnecting' && <Badge tone="danger">Reconnexion…</Badge>}
          {/* Un sondage n'a pas de score (QM-24 RB-14) ; connu dès le premier résultat. */}
          {!state.poll && <span className="typo-label text-ink-muted">Score {state.totalScore}</span>}
        </div>
      </header>
      <main className="flex flex-1 flex-col px-(--space-4) pb-(--space-5)">
        {!token ? (
          <Centered>
            <p className="typo-h2 text-ink">Vous n’avez pas encore rejoint cette séance.</p>
            <p className="mt-(--space-2) typo-body text-ink-muted">Rejoignez-la avec le code affiché par l’enseignant.</p>
          </Centered>
        ) : state.connection.status === 'closed' && state.phase !== 'ended' ? (
          <Centered>
            <p className="typo-h2 text-ink">{CLOSED_MESSAGES[state.connection.reason]}</p>
          </Centered>
        ) : (
          <Screen state={state} onToggle={live.toggle} onSubmit={live.submit} />
        )}
      </main>
    </div>
  )
}

function Screen({
  state,
  onToggle,
  onSubmit,
}: {
  state: PlayState
  onToggle: (choiceId: string) => void
  onSubmit: (choiceIds: string[]) => void
}) {
  const now = useNow(state.phase === 'question')

  if (state.phase === 'waiting' || !state.question) {
    return (
      <Centered>
        <p className="typo-h2 text-ink">
          {state.connection.status === 'open' ? 'Vous êtes connecté.' : 'Connexion à la séance…'}
        </p>
        <p className="mt-(--space-2) typo-body text-ink-muted">La question s’affichera ici dès que l’enseignant la lance.</p>
      </Centered>
    )
  }

  if (state.phase === 'ended' && state.poll) {
    return (
      <Centered>
        <p className="typo-label text-accent">Sondage terminé</p>
        <p className="mt-(--space-2) typo-display-lg text-ink">Merci pour vos réponses !</p>
      </Centered>
    )
  }

  if (state.phase === 'ended') {
    return (
      <Centered>
        <p className="typo-label text-accent">Quiz terminé</p>
        <p className="mt-(--space-2) typo-display-lg text-ink">{state.totalScore} points</p>
        <div className="mt-(--space-6) w-full overflow-hidden">
          <Podium ranking={state.ranking} />
        </div>
      </Centered>
    )
  }

  const { question } = state

  if (state.phase === 'result' && state.result?.poll) {
    return (
      <Centered>
        <p className="typo-display-lg text-ink" role="status">
          {state.result.answered ? 'Réponse enregistrée' : 'Pas de réponse'}
        </p>
        <p className="mt-(--space-3) typo-body text-ink-muted">Ce quiz est un sondage : aucune réponse n’est juste ou fausse.</p>
      </Centered>
    )
  }

  if (state.phase === 'result' && state.result) {
    const { result } = state
    const correctLabels = question.choices
      .map((choice, index) => ({ ...choice, index }))
      .filter((choice) => result.correctChoiceIds.includes(choice.id))
    return (
      <Centered>
        <p className={`typo-display-lg ${result.correct ? 'text-success' : 'text-accent'}`} role="status">
          {!result.answered ? 'Pas de réponse' : result.correct ? 'Bonne réponse !' : 'Mauvaise réponse'}
        </p>
        <p className="mt-(--space-3) typo-h2 text-ink">+{result.points} points</p>
        <p className="mt-(--space-1) typo-body text-ink-muted">Score total : {state.totalScore}</p>
        <p className="mt-(--space-5) typo-body-small text-ink-muted">
          Réponse attendue : {correctLabels.map((c) => `${choiceLetter(c.index)}. ${c.label}`).join(', ')}
        </p>
      </Centered>
    )
  }

  const seconds = secondsLeft(state.deadline, now)
  const open = canAnswer(state, now)
  const qcm = question.type === 'QCM'

  return (
    <div className="flex flex-1 flex-col gap-(--space-4)">
      <Countdown seconds={seconds} ratio={elapsedRatio(state.deadline, question.durationSeconds, now)} size="md" />
      <h1 className="typo-h2 text-ink">{question.statement}</h1>
      {question.imageUrl && <img src={question.imageUrl} alt="" className="max-h-48 self-center rounded-md object-contain" />}

      {!qcm ? (
        <p className="typo-body text-ink-muted">Ce type de question ne se répond pas encore depuis le téléphone.</p>
      ) : (
        <div className="grid flex-1 content-start gap-(--space-3)">
          {question.choices.map((choice, index) => {
            const selected = state.selection.includes(choice.id)
            return (
              <button
                key={choice.id}
                type="button"
                disabled={!open}
                aria-pressed={question.multiple ? selected : undefined}
                onClick={() => (question.multiple ? onToggle(choice.id) : onSubmit([choice.id]))}
                className={`flex min-h-16 items-center gap-(--space-3) rounded-md px-(--space-4) py-(--space-3) text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed ${choiceStyle(index)} ${
                  selected ? 'ring-4 ring-ink' : ''
                } ${!open && !selected ? 'opacity-48' : ''}`}
              >
                <span className="typo-h2">{choiceLetter(index)}</span>
                <span className="typo-body font-bold">{choice.label}</span>
              </button>
            )
          })}
          {question.multiple && (
            <Button size="lg" disabled={!open || state.selection.length === 0} onClick={() => onSubmit(state.selection)}>
              Valider ma réponse
            </Button>
          )}
        </div>
      )}

      <p role="status" aria-live="polite" className="text-center typo-body">
        {state.sending === 'sending' && <span className="text-ink-muted">Envoi…</span>}
        {state.sending === 'accepted' && <span className="text-success">Réponse enregistrée. Attendez la fin de la question.</span>}
        {state.sending === 'refused' && <span className="text-accent">{state.refusal}</span>}
        {state.sending === 'idle' && seconds === 0 && <span className="text-ink-muted">Temps écoulé.</span>}
      </p>
    </div>
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center text-center">{children}</div>
}
