import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import type { AppError } from '@/shared/domain/AppError'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Spinner } from '@/shared/ui/Spinner'
import type { QuizItem } from '../../domain/PresentationPlan'
import { remainingSeconds, type QuizSession } from '../../domain/QuizSession'
import { StageFrame } from './QuizSlide'

/**
 * QM-15 (CU2.2) — Écran projeté d'une séance de quiz en direct :
 * salle d'attente (code PIN 6 caractères, QR code, lien, participants), question en cours, podium final.
 */
export function QuizSessionView({
  quiz,
  session,
  loading,
  busy,
  error,
  onStart,
  onNextQuestion,
  onCancel,
  onFinish,
}: {
  quiz: QuizItem
  session: QuizSession | null
  loading: boolean
  busy: boolean
  error: AppError | null
  onStart: () => void
  onNextQuestion: () => void
  onCancel: () => void
  onFinish: () => void
}) {
  const [qrUrl, setQrUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0)

  const sessionLink = session?.link
  useEffect(() => {
    if (!sessionLink) {
      setQrUrl(null)
      return
    }
    let cancelled = false
    QRCode.toDataURL(sessionLink, { width: 192, margin: 1 }).then(
      (url) => {
        if (!cancelled) setQrUrl(url)
      },
      () => {
        if (!cancelled) setQrUrl(null)
      },
    )
    return () => {
      cancelled = true
    }
  }, [sessionLink])

  const currentQuestion = session?.currentQuestion ?? null
  useEffect(() => {
    if (!currentQuestion) {
      setSecondsLeft(0)
      return
    }
    const update = () => setSecondsLeft(remainingSeconds(currentQuestion))
    update()
    const timer = setInterval(update, 250)
    return () => clearInterval(timer)
  }, [currentQuestion])

  if (loading) {
    return (
      <StageFrame step="1. LANCER">
        <Spinner />
        <p className="mt-(--space-4) typo-body text-ink-muted">Ouverture de la séance…</p>
      </StageFrame>
    )
  }

  if (!session) {
    return (
      <StageFrame step="1. LANCER">
        <h2 className="typo-display-lg text-ink">{quiz.title}</h2>
        <p role="alert" className="mt-(--space-4) rounded-sm bg-danger px-(--space-4) py-(--space-3) typo-body text-danger-ink">
          {error?.message ?? 'Impossible d’ouvrir la séance du quiz.'}
        </p>
        <Button variant="secondary" size="lg" className="mt-(--space-6)" onClick={onFinish}>
          Revenir à la présentation
        </Button>
      </StageFrame>
    )
  }

  if (session.state === 'EN_ATTENTE') {
    const copyLink = async () => {
      try {
        await navigator.clipboard.writeText(session.link)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      } catch {
        // Presse-papiers indisponible : le lien reste visible et sélectionnable.
      }
    }

    return (
      <StageFrame step="1. REJOINDRE">
        <h2 className="typo-h2 text-ink">{quiz.title}</h2>

        <div className="mt-(--space-5) flex flex-wrap items-center justify-center gap-(--space-6) rounded-lg bg-stage-card p-(--space-6) text-stage-card-ink shadow-stage">
          {qrUrl && (
            <img
              src={qrUrl}
              alt={`QR code pour rejoindre le quiz avec le code ${session.code}`}
              className="size-44 rounded-sm"
            />
          )}
          <div className="flex flex-col items-center sm:items-start">
            <span className="typo-label text-ink-muted">CODE DE LA SÉANCE</span>
            <p className="mt-(--space-1) typo-code-lg select-text text-stage-card-ink">{session.code}</p>
            <p className="mt-(--space-2) max-w-xs break-all typo-body-small select-text text-ink-muted">{session.link}</p>
            <Button type="button" variant="secondary" size="sm" className="mt-(--space-3)" onClick={copyLink}>
              {copied ? 'Lien copié' : 'Copier le lien'}
            </Button>
          </div>
        </div>

        <p className="mt-(--space-5) typo-h2 text-ink" aria-live="polite">
          {session.participantCount === 0
            ? 'En attente des participants…'
            : `${session.participantCount} participant${session.participantCount > 1 ? 's' : ''} connecté${session.participantCount > 1 ? 's' : ''}`}
        </p>

        {error && (
          <p role="alert" className="mt-(--space-3) rounded-sm bg-danger px-(--space-4) py-(--space-2) typo-body-small text-danger-ink">
            {error.message}
          </p>
        )}

        <div className="mt-(--space-5) flex flex-wrap justify-center gap-(--space-3)">
          <Button variant="ghost" size="lg" onClick={onCancel} disabled={busy}>
            Annuler
          </Button>
          <Button variant="accent" size="lg" onClick={onStart} disabled={busy}>
            Démarrer le quiz
          </Button>
        </div>
      </StageFrame>
    )
  }

  if (session.state === 'EN_COURS' && currentQuestion) {
    const isLastQuestion = currentQuestion.order >= session.questionCount
    return (
      <StageFrame step="2. RÉPONDRE">
        <div className="flex flex-wrap items-center justify-center gap-(--space-2)">
          <Badge tone="brand">
            Question {currentQuestion.order} / {session.questionCount}
          </Badge>
          <Badge>{currentQuestion.type}</Badge>
        </div>
        <h2 className="mt-(--space-4) max-w-3xl typo-display-lg text-ink">{currentQuestion.statement}</h2>
        <p className="mt-(--space-5) typo-code-lg tabular-nums text-accent" aria-live="off">
          {secondsLeft} s
        </p>
        {error && (
          <p role="alert" className="mt-(--space-3) rounded-sm bg-danger px-(--space-4) py-(--space-2) typo-body-small text-danger-ink">
            {error.message}
          </p>
        )}
        <Button variant="accent" size="lg" className="mt-(--space-6)" onClick={onNextQuestion} disabled={busy}>
          {isLastQuestion ? 'Terminer le quiz' : 'Question suivante'}
        </Button>
      </StageFrame>
    )
  }

  return (
    <StageFrame step="3. PODIUM">
      <h2 className="typo-display-lg text-ink">{quiz.title}</h2>
      {session.ranking.length === 0 ? (
        <p className="mt-(--space-4) typo-body text-ink-muted">Aucun score enregistré pour cette séance.</p>
      ) : (
        <ol className="mt-(--space-5) flex w-full max-w-xl flex-col gap-(--space-3)">
          {session.ranking.map((row, idx) => {
            const rankColor =
              row.rank === 1
                ? 'text-podium-gold shadow-podium border-podium-gold'
                : row.rank === 2
                  ? 'text-podium-silver border-podium-silver'
                  : row.rank === 3
                    ? 'text-podium-bronze border-podium-bronze'
                    : 'text-ink border-border'
            return (
              <li
                key={`${row.pseudo}-${idx}`}
                className={`flex items-center justify-between rounded-md border bg-surface-300 px-(--space-5) py-(--space-3) ${rankColor}`}
              >
                <span className="typo-h2">
                  #{row.rank} · <span className="text-ink">{row.pseudo}</span>
                </span>
                <span className="typo-h2 tabular-nums text-ink">{row.score} pts</span>
              </li>
            )
          })}
        </ol>
      )}
      <Button variant="secondary" size="lg" className="mt-(--space-6)" onClick={onFinish} disabled={busy}>
        Clôturer le quiz
      </Button>
    </StageFrame>
  )
}
