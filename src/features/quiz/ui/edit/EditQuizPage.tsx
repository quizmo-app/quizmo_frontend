import { useEffect, useRef, type FormEvent } from 'react'
import { Link, useBlocker, useNavigate, useParams } from 'react-router'
import { defaultMessages } from '@/shared/domain/AppError'
import { paths, type FlashState } from '@/shared/routing/paths'
import { useFlash } from '@/shared/routing/useFlash'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Dialog } from '@/shared/ui/Dialog'
import { Notice } from '@/shared/ui/Notice'
import { TeacherLayout } from '@/shared/ui/TeacherLayout'
import { useEditQuiz } from '../../application/useEditQuiz'
import type { Question } from '../../domain/Quiz'
import type { QuestionImageRepository } from '../../domain/QuestionImageRepository'
import type { QuizRepository } from '../../domain/QuizRepository'
import { QuestionImageDraftField } from '../image/QuestionImageDraftField'
import { McqQuestionForm } from '../McqQuestionForm'
import { OpenQuestionForm } from '../OpenQuestionForm'
import { PreservedQuestionCard } from './PreservedQuestionCard'

const inputClass = 'rounded-sm border border-border bg-surface-300 px-(--space-3) py-(--space-2) typo-body text-ink'

/**
 * CU1.7 : « Éditer le titre, la durée ou les questions » d'un quiz choisi dans l'éditeur de cours.
 * La position du quiz se change dans l'éditeur de cours (structure, QM-17), pas ici.
 * QM-26 : l'image de chaque question s'ajoute, se remplace ou se retire ici aussi, envoyée à l'enregistrement.
 */
export function EditQuizPage({
  repository,
  imageRepository,
}: {
  repository: QuizRepository
  /** QM-26 : envoi des images des questions après l'enregistrement du quiz. */
  imageRepository: QuestionImageRepository
}) {
  const { courseId = '', quizId = '' } = useParams()
  const editor = useEditQuiz(repository, imageRepository, quizId)
  const navigate = useNavigate()
  // Message transmis par la navigation (ex. « Copie créée », QM-30).
  const flash = useFlash()
  const backToCourse = paths.courseEditor(courseId)
  const here = paths.editQuiz(courseId, quizId)

  // Quitter avec des modifications non enregistrées demande confirmation (sauf juste après l'enregistrement).
  const leavingAfterSave = useRef(false)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      editor.dirty && !leavingAfterSave.current && currentLocation.pathname !== nextLocation.pathname,
  )

  const { state, saved, errors, save } = editor

  // 401 pendant l'enregistrement : redirection vers la connexion (R17-07), qui ramène ici ensuite.
  useEffect(() => {
    if (save.status !== 'error' || save.error.code !== 'UNAUTHENTICATED') return
    leavingAfterSave.current = true
    navigate(paths.login(here))
  }, [save, navigate, here])

  if (state.status === 'loading' || state.status === 'idle') {
    return (
      <TeacherLayout>
        <BackToCourse to={backToCourse} />
        <p aria-busy="true" className="mt-(--space-5) typo-body text-ink-muted">
          Chargement du quiz…
        </p>
      </TeacherLayout>
    )
  }

  if (state.status === 'error' || state.status === 'empty' || !saved) {
    const error = state.status === 'error' ? state.error : null
    const unreachable = error?.code === 'QUIZ_NOT_FOUND' || error?.code === 'QUIZ_NOT_OWNED'
    return (
      <TeacherLayout>
        <BackToCourse to={backToCourse} />
        <div className="mt-(--space-5)">
          <Notice
            tone="danger"
            title={
              error?.code === 'UNAUTHENTICATED'
                ? 'Session expirée'
                : unreachable
                  ? 'Ce quiz n’est pas accessible'
                  : 'Ce quiz ne se charge pas'
            }
            action={
              error?.code === 'UNAUTHENTICATED' ? (
                <Button size="sm" onClick={() => navigate(paths.login(here))}>
                  Se reconnecter
                </Button>
              ) : unreachable ? (
                <Button size="sm" onClick={() => navigate(backToCourse)}>
                  Retour au cours
                </Button>
              ) : (
                <Button size="sm" onClick={editor.reload}>
                  Réessayer
                </Button>
              )
            }
          >
            {error?.message ?? defaultMessages.QUIZ_NOT_FOUND}
          </Notice>
        </div>
      </TeacherLayout>
    )
  }

  const saving = save.status === 'saving'
  const invalidQuestionCount = Object.keys(errors.byQuestion).length
  const failedImageCount = Object.keys(editor.imageErrors).length + editor.lostImageCount

  // QM-26 : champ « Image » d'une question QCM ou réponse libre (brouillon jusqu'à l'enregistrement).
  function imageField(question: Question) {
    const change = editor.imageChanges[question.id]
    return (
      <QuestionImageDraftField
        file={change?.kind === 'replace' ? change.file : null}
        onChange={(file) => (file ? editor.chooseImage(question.id, file) : editor.removeImage(question.id))}
        disabled={saving}
        savedImage={question.image ?? null}
        savedImageRemoved={change?.kind === 'remove'}
        onKeepSavedImage={() => editor.keepSavedImage(question.id)}
        serverError={editor.imageErrors[question.id]?.message ?? null}
      />
    )
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const quiz = await editor.submit()
    if (!quiz) return
    leavingAfterSave.current = true
    const navState: FlashState = { flash: { tone: 'success', message: `Le quiz « ${quiz.title} » est enregistré.` } }
    navigate(backToCourse, { state: navState })
  }

  return (
    <TeacherLayout>
      <BackToCourse to={backToCourse} />

      <div className="mt-(--space-3)">
        <p className="typo-label text-ink-muted">Modifier le quiz</p>
        <h1 className="typo-display-lg break-words text-ink">{saved.title}</h1>
        <div className="mt-(--space-3) flex flex-wrap items-center gap-(--space-2)">
          <Badge tone="brand">{saved.afterPage !== null ? `Après la page ${saved.afterPage}` : 'Non inséré'}</Badge>
          <Badge>
            {saved.questions.length} question{saved.questions.length > 1 ? 's' : ''}
          </Badge>
        </div>
        <p className="mt-(--space-2) typo-body-small text-ink-muted">
          Pour changer la place du quiz dans le cours, déplacez-le depuis l’éditeur du cours. Les images ajoutées,
          remplacées ou retirées sont envoyées à l’enregistrement du quiz : rien n’est envoyé si vous quittez sans
          enregistrer.{' '}
          <Link to={paths.previewQuiz(courseId, quizId)} className="font-bold text-brand underline">
            Prévisualiser le quiz enregistré
          </Link>
        </p>
      </div>

      {flash && (
        <div className="mt-(--space-4)">
          <Notice tone="success">{flash.message}</Notice>
        </div>
      )}

      <form
        onSubmit={onSubmit}
        noValidate
        className="mt-(--space-5) flex flex-col gap-(--space-3) rounded-md border border-border bg-surface-200 p-(--space-5) shadow-card"
      >
        <label htmlFor="quiz-title" className="typo-label text-ink-muted">
          Titre du quiz
        </label>
        <input
          id="quiz-title"
          value={editor.title}
          onChange={(event) => editor.setTitle(event.target.value)}
          disabled={saving}
          aria-invalid={errors.title ? true : undefined}
          className={`${inputClass} ${errors.title ? 'border-danger' : ''}`}
        />
        {errors.title && (
          <p role="alert" className="typo-body-small text-danger">
            {defaultMessages[errors.title]}
          </p>
        )}

        <label htmlFor="quiz-default-duration" className="typo-label text-ink-muted">
          Durée par défaut des questions (secondes)
        </label>
        <input
          id="quiz-default-duration"
          type="number"
          value={editor.defaultDurationSeconds}
          onChange={(event) => editor.setDefaultDurationSeconds(Number(event.target.value))}
          disabled={saving}
          aria-invalid={errors.defaultDuration ? true : undefined}
          className={`w-32 ${inputClass} ${errors.defaultDuration ? 'border-danger' : ''}`}
        />
        {errors.defaultDuration && (
          <p role="alert" className="typo-body-small text-danger">
            {defaultMessages[errors.defaultDuration]} Elle doit être comprise entre 5 et 300 secondes.
          </p>
        )}

        {errors.quiz && (
          <p role="alert" className="typo-body-small text-danger">
            {defaultMessages[errors.quiz]}
          </p>
        )}

        <div className="flex flex-col gap-(--space-4)">
          {editor.questions.map((question, index) => {
            const common = {
              index,
              onRemove: () => editor.removeQuestion(question.id),
              onMoveUp: () => editor.moveQuestion(index, -1),
              onMoveDown: () => editor.moveQuestion(index, 1),
            }
            if (question.type === 'MCQ') {
              return (
                <McqQuestionForm
                  key={question.id}
                  {...common}
                  question={question}
                  errors={errors.byQuestion[question.id] ?? []}
                  onChange={(updated) => editor.updateQuestion(question.id, updated)}
                  imageField={imageField(question)}
                />
              )
            }
            if (question.type === 'OPEN') {
              return (
                <OpenQuestionForm
                  key={question.id}
                  {...common}
                  question={question}
                  errors={errors.byQuestion[question.id] ?? []}
                  onChange={(updated) => editor.updateQuestion(question.id, updated)}
                  imageField={imageField(question)}
                />
              )
            }
            return <PreservedQuestionCard key={question.id} {...common} question={question} />
          })}
        </div>

        <div className="flex flex-wrap gap-(--space-3)">
          <Button type="button" variant="secondary" onClick={editor.addMcqQuestion} disabled={saving}>
            + Question QCM
          </Button>
          <Button type="button" variant="secondary" onClick={editor.addOpenQuestion} disabled={saving}>
            + Question réponse libre
          </Button>
        </div>

        {failedImageCount > 0 && (
          <Notice
            tone="danger"
            title={`${failedImageCount} image${failedImageCount > 1 ? 's' : ''} non enregistrée${failedImageCount > 1 ? 's' : ''}`}
          >
            {editor.lostImageCount > 0
              ? 'Le quiz est bien enregistré, mais une image n’a pas pu être rattachée à sa question : choisissez-la de nouveau, puis enregistrez.'
              : 'Le quiz est bien enregistré. Corrigez l’image de la question signalée puis enregistrez de nouveau, ou retirez-la.'}
          </Notice>
        )}

        {save.status === 'error' && save.error.code !== 'UNAUTHENTICATED' && (
          <p role="alert" className="rounded-sm bg-danger px-(--space-3) py-(--space-2) typo-body-small text-danger-ink">
            {save.error.message}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-(--space-3)">
          {invalidQuestionCount > 0 ? (
            <span className="typo-body-small font-bold text-danger">
              {invalidQuestionCount} question{invalidQuestionCount > 1 ? 's' : ''} à corriger
            </span>
          ) : (
            <span className="typo-body-small text-ink-muted">{editor.dirty ? 'Modifications non enregistrées' : ''}</span>
          )}
          <div className="ml-auto flex gap-(--space-3)">
            <Button type="button" variant="secondary" onClick={editor.discard} disabled={saving || !editor.dirty}>
              Annuler les modifications
            </Button>
            <Button type="submit" disabled={saving || !editor.dirty}>
              {save.status === 'saving' ? (save.step === 'images' ? 'Envoi des images…' : 'Enregistrement…') : 'Enregistrer'}
            </Button>
          </div>
        </div>
      </form>

      <Dialog
        open={blocker.state === 'blocked'}
        title="Quitter sans enregistrer ?"
        onClose={() => blocker.reset?.()}
        actions={
          <>
            <Button variant="ghost" onClick={() => blocker.proceed?.()}>
              Quitter sans enregistrer
            </Button>
            <Button onClick={() => blocker.reset?.()}>Rester sur le quiz</Button>
          </>
        }
      >
        Vos modifications du quiz seront perdues, images comprises.
      </Dialog>
    </TeacherLayout>
  )
}

function BackToCourse({ to }: { to: string }) {
  return (
    <Link
      to={to}
      className="typo-button inline-flex items-center gap-(--space-1) rounded-full text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
    >
      <span aria-hidden="true">←</span> Retour au cours
    </Link>
  )
}
