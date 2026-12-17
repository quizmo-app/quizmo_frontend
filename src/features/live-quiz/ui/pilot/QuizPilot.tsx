import { useState, type ReactNode } from 'react'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Dialog } from '@/shared/ui/Dialog'
import { Notice } from '@/shared/ui/Notice'
import { useQuizPilot } from '../../application/useQuizPilot'
import { elapsedRatio, secondsLeft } from '../../domain/countdown'
import type { LiveSessionGateway } from '../../domain/LiveSessionGateway'
import { ChoiceGrid, Countdown, Distribution, Podium, RankingList } from '../LiveParts'
import { JoinQrCode } from './JoinQrCode'
import { useNow } from '../useNow'

/**
 * QM-19 : écran projeté pendant le quiz. Salle d'attente (code), puis pour chaque question :
 * « Démarrer la question », chrono serveur et compteur de réponses, « Clore maintenant »,
 * correction et classement ; podium final après la dernière question.
 */
export function QuizPilot({
  gateway,
  courseId,
  quiz,
  onClosed,
}: {
  gateway: LiveSessionGateway
  courseId: string
  quiz: { quizId: string; title: string; questionCount: number }
  /** Le quiz est clôturé côté serveur : la présentation reprend. */
  onClosed: () => void
}) {
  const pilot = useQuizPilot(gateway, courseId, quiz)
  const { state, busy, actionError, connection } = pilot
  const now = useNow(state.phase === 'running')
  const [confirmClose, setConfirmClose] = useState(false)

  const total = 'session' in state ? state.session.questionCount : quiz.questionCount
  const inProgress = state.phase === 'ready' || state.phase === 'running' || state.phase === 'resuming'

  const close = async () => {
    setConfirmClose(false)
    if (await pilot.closeQuiz()) onClosed()
  }

  const cancel = async () => {
    if (await pilot.cancelQuiz()) onClosed()
  }

  let body: ReactNode = null
  let step = 'Quiz'
  switch (state.phase) {
    case 'loading':
      body = <p className="typo-h2 text-ink-muted">Ouverture de la séance…</p>
      break

    case 'failed':
      body = (
        <>
          <Notice tone="danger" title="Le quiz ne peut pas être lancé">
            {state.error.message}
          </Notice>
          <Button size="lg" variant="secondary" className="mt-(--space-5)" onClick={close}>
            Revenir au cours
          </Button>
        </>
      )
      break

    case 'waiting': {
      step = 'Salle d’attente'
      const joinUrl = new URL(state.session.joinPath, globalThis.location?.origin ?? 'http://localhost').href
      body = (
        <>
          <p className="typo-h2 text-ink-muted">Pour rejoindre le quiz, saisissez le code</p>
          <p className="mt-(--space-3) typo-display-xl tracking-[0.2em] text-ink" aria-label={`Code ${state.session.code.split('').join(' ')}`}>
            {state.session.code}
          </p>
          <p className="mt-(--space-2) typo-body text-ink-muted">ou scannez le QR code</p>
          <JoinQrCode url={joinUrl} code={state.session.code} />
          <p className="mt-(--space-6) typo-h2 text-ink" role="status">
            {state.session.participantCount} étudiant{state.session.participantCount > 1 ? 's' : ''} connecté
            {state.session.participantCount > 1 ? 's' : ''}
          </p>
          <div className="mt-(--space-5) flex flex-wrap justify-center gap-(--space-3)">
            <Button
              size="lg"
              variant="accent"
              disabled={busy !== null || state.session.participantCount === 0}
              title={state.session.participantCount === 0 ? 'Attendez qu’au moins un étudiant rejoigne le quiz.' : undefined}
              onClick={() => void pilot.startQuiz()}
            >
              {busy === 'start' ? 'Démarrage…' : 'Démarrer le quiz'}
            </Button>
            <Button size="lg" variant="secondary" disabled={busy !== null} onClick={() => void cancel()}>
              {busy === 'cancel' ? 'Annulation…' : 'Annuler le quiz'}
            </Button>
          </div>
        </>
      )
      break
    }

    case 'ready': {
      const next = state.nextOrder <= total ? pilot.questionAt(state.nextOrder) : null
      const poll = state.results?.poll === true
      step = state.closed ? `Question ${state.closed.order} sur ${total} · ${poll ? 'réponses' : 'correction'}` : 'Prêt à démarrer'
      body = (
        <div className="grid w-full gap-(--space-6) text-left lg:grid-cols-[2fr_1fr]">
          <section aria-label="Résultats de la question">
            {state.closed ? (
              <>
                <h2 className="typo-display-lg text-ink">{state.closed.statement}</h2>
                {state.results ? (
                  <>
                    <p className="mt-(--space-2) typo-body text-ink-muted">
                      {state.results.answers} réponse{state.results.answers > 1 ? 's' : ''} sur {state.results.participants}{' '}
                      étudiant{state.results.participants > 1 ? 's' : ''}
                    </p>
                    <div className="mt-(--space-5)">
                      <Distribution tallies={state.results.distribution} answers={state.results.answers} />
                    </div>
                  </>
                ) : (
                  <p className="mt-(--space-3) typo-body text-ink-muted">Question close. La répartition n’a pas été reçue (reconnexion).</p>
                )}
              </>
            ) : (
              <>
                <h2 className="typo-display-lg text-ink">{quiz.title}</h2>
                <p className="mt-(--space-3) typo-h2 text-ink-muted">
                  {state.session.participantCount} étudiant{state.session.participantCount > 1 ? 's' : ''} prêt
                  {state.session.participantCount > 1 ? 's' : ''} · {total} question{total > 1 ? 's' : ''}
                </p>
              </>
            )}
          </section>
          <aside className="flex flex-col gap-(--space-4)">
            {state.closed && !poll && (
              <div>
                <h3 className="typo-label text-accent">Classement</h3>
                <div className="mt-(--space-2)">
                  <RankingList ranking={state.ranking} />
                </div>
              </div>
            )}
            <div className="rounded-md border border-border bg-surface-300 p-(--space-4)">
              {next ? (
                <>
                  <p className="typo-label text-ink-muted">
                    Question {next.order} sur {total}
                  </p>
                  <p className="mt-(--space-1) typo-body text-ink">{next.statement}</p>
                  <Button size="lg" variant="accent" className="mt-(--space-4) w-full" disabled={busy !== null} onClick={() => pilot.startQuestion(next.order)}>
                    {busy === 'start-question' ? 'Démarrage…' : 'Démarrer la question'}
                  </Button>
                </>
              ) : state.nextOrder > total ? (
                <>
                  <p className="typo-body text-ink">Toutes les questions ont été jouées.</p>
                  <Button size="lg" variant="accent" className="mt-(--space-4) w-full" disabled={busy !== null} onClick={() => void pilot.finish()}>
                    {busy === 'finish' ? 'Calcul du podium…' : 'Terminer le quiz'}
                  </Button>
                </>
              ) : (
                <p className="typo-body text-ink-muted">Chargement des questions…</p>
              )}
            </div>
          </aside>
        </div>
      )
      break
    }

    case 'resuming':
      step = `Question ${state.order} sur ${total}`
      body = <p className="typo-h2 text-ink-muted">Question {state.order} en cours : reprise du direct…</p>
      break

    case 'running': {
      const { question } = state
      const seconds = secondsLeft(state.deadline, now)
      const everyone = state.participants > 0 && state.answers >= state.participants
      step = `Question ${question.order} sur ${total}`
      body = (
        <div className="flex w-full flex-col items-center gap-(--space-5)">
          <h2 className="typo-display-lg text-ink">{question.statement}</h2>
          {question.imageUrl && <img src={question.imageUrl} alt="" className="max-h-56 rounded-md object-contain" />}
          <ChoiceGrid choices={question.choices} />
          <div className="grid w-full items-center gap-(--space-5) sm:grid-cols-[1fr_auto_1fr]">
            <p className="typo-h2 text-ink sm:text-left" role="status" aria-live="polite">
              {state.answers} / {state.participants} réponse{state.answers > 1 ? 's' : ''}
            </p>
            <div className="w-48">
              <Countdown seconds={seconds} ratio={elapsedRatio(state.deadline, question.durationSeconds, now)} />
            </div>
            <div className="sm:text-right">
              {seconds === 0 ? (
                <p className="typo-body text-ink-muted">Temps écoulé : correction en cours…</p>
              ) : (
                <Button
                  size="lg"
                  variant={everyone ? 'accent' : 'secondary'}
                  disabled={busy !== null}
                  onClick={() => void pilot.closeQuestion(question.questionId)}
                >
                  {busy === 'close-question' ? 'Clôture…' : 'Clore maintenant'}
                </Button>
              )}
              {everyone && seconds > 0 && <p className="mt-(--space-1) typo-body-small text-success">Tout le monde a répondu.</p>}
            </div>
          </div>
        </div>
      )
      break
    }

    case 'finished':
      step = state.ranking.length === 0 ? 'Fin du quiz' : 'Podium'
      body = (
        <>
          {state.ranking.length === 0 ? (
            // Sondage (QM-24 RB-14) : la séance se termine sans classement.
            <>
              <h2 className="typo-display-lg text-ink">Merci pour vos réponses !</h2>
              <p className="mt-(--space-3) typo-h2 text-ink-muted">Ce quiz n’a pas de classement.</p>
            </>
          ) : (
            <>
              <h2 className="typo-display-lg text-ink">Bravo à tous !</h2>
              <div className="mt-(--space-6)">
                <Podium ranking={state.ranking} />
              </div>
            </>
          )}
          {state.ranking.length > 3 && (
            <div className="mx-auto mt-(--space-5) w-full max-w-md text-left">
              <RankingList ranking={state.ranking.slice(3)} limit={7} />
            </div>
          )}
          <Button size="lg" variant="accent" className="mt-(--space-6)" disabled={busy !== null} onClick={close}>
            Revenir au cours
          </Button>
        </>
      )
      break

    case 'cancelled':
      body = (
        <>
          <p className="typo-h2 text-ink">Ce quiz a été annulé.</p>
          <Button size="lg" variant="secondary" className="mt-(--space-5)" onClick={close}>
            Revenir au cours
          </Button>
        </>
      )
      break
  }

  return (
    <div className="flex size-full items-center justify-center">
      <div className="flex max-h-full w-full max-w-6xl flex-col overflow-y-auto rounded-lg border border-border bg-surface-200 p-(--space-7)">
        <header className="flex flex-wrap items-center justify-between gap-(--space-3)">
          <div className="flex flex-wrap items-center gap-(--space-3)">
            <span className="typo-label text-accent">{step}</span>
            <span className="typo-label text-ink-muted">{quiz.title}</span>
            {connection.status === 'reconnecting' && <Badge tone="danger">Reconnexion au direct…</Badge>}
            {connection.status === 'closed' && <Badge tone="danger">Direct indisponible : rechargez la page</Badge>}
          </div>
          {inProgress && (
            <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => setConfirmClose(true)}>
              Clôturer le quiz
            </Button>
          )}
        </header>

        {actionError && (
          <div className="mt-(--space-4)">
            <Notice tone="danger">{actionError.message}</Notice>
          </div>
        )}

        <div className="mt-(--space-6) flex flex-1 flex-col items-center justify-center text-center">{body}</div>
      </div>

      <Dialog
        open={confirmClose}
        title="Clôturer le quiz maintenant ?"
        onClose={() => setConfirmClose(false)}
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirmClose(false)}>
              Continuer le quiz
            </Button>
            <Button variant="danger" onClick={close}>
              Clôturer le quiz
            </Button>
          </>
        }
      >
        Les questions restantes ne seront pas jouées. Les réponses et les scores déjà obtenus sont conservés.
      </Dialog>
    </div>
  )
}
