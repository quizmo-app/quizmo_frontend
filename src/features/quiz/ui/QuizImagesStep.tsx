import { useState } from 'react'
import { Button } from '@/shared/ui/Button'
import { Notice } from '@/shared/ui/Notice'
import { Spinner } from '@/shared/ui/Spinner'
import { useQuestionImages, type ImageSlot, type PendingImage } from '../application/useQuestionImages'
import type { Question, Quiz } from '../domain/Quiz'
import type { QuestionImageRepository } from '../domain/QuestionImageRepository'
import { ImagePicker } from './image/ImagePicker'
import { StudentQuestionPreview } from './image/StudentQuestionPreview'

/**
 * QM-26, après l'enregistrement du quiz : les images choisies sont envoyées aux questions créées.
 * L'enseignant peut ensuite ajouter, remplacer ou retirer l'image de chaque question (enregistré
 * tout de suite) et voir le rendu côté étudiant.
 */
export function QuizImagesStep({
  quiz,
  pending,
  repository,
  onDone,
}: {
  quiz: Quiz
  pending: PendingImage[]
  repository: QuestionImageRepository
  onDone: () => void
}) {
  const { slots, upload, remove, busy } = useQuestionImages(repository, quiz.questions, pending)
  const failures = Object.values(slots).filter((slot) => slot.error).length

  return (
    <section className="flex flex-col gap-(--space-4) rounded-md border border-border bg-surface-200 p-(--space-5) shadow-card">
      <div>
        <span className="typo-label text-success">Quiz enregistré</span>
        <h2 className="mt-(--space-1) typo-h2 text-ink">Images du quiz « {quiz.title} »</h2>
        <p className="mt-(--space-1) typo-body-small text-ink-muted">
          Chaque image est enregistrée dès que vous la choisissez. Une question n’a qu’une image : en choisir une autre
          remplace la précédente.
        </p>
      </div>

      {failures > 0 && (
        <Notice tone="danger" title={`${failures} image${failures > 1 ? 's' : ''} non enregistrée${failures > 1 ? 's' : ''}`}>
          Le quiz est bien enregistré. Choisissez une autre image pour la question concernée, ou terminez sans elle.
        </Notice>
      )}

      <ol className="flex flex-col gap-(--space-3)">
        {quiz.questions.map((question, index) => (
          <QuestionImageCard
            key={question.id}
            question={question}
            index={index}
            slot={slots[question.id]}
            onFile={(file) => void upload(question.id, file)}
            onRemove={() => void remove(question.id)}
          />
        ))}
      </ol>

      <div className="flex items-center justify-end gap-(--space-3)">
        {busy && <span className="typo-body-small text-ink-muted">Envoi en cours…</span>}
        <Button onClick={onDone} disabled={busy}>
          Terminer
        </Button>
      </div>
    </section>
  )
}

function QuestionImageCard({
  question,
  index,
  slot,
  onFile,
  onRemove,
}: {
  question: Question
  index: number
  slot: ImageSlot
  onFile: (file: File) => void
  onRemove: () => void
}) {
  const [preview, setPreview] = useState(false)
  const image = slot.image

  return (
    <li className="flex flex-col gap-(--space-3) rounded-md border border-border p-(--space-4)">
      <div className="flex flex-wrap items-start justify-between gap-(--space-2)">
        <div className="min-w-0">
          <span className="typo-label text-ink-muted">
            Question {index + 1} · {question.type === 'MCQ' ? 'QCM' : 'Réponse libre'}
          </span>
          <p className="typo-body text-ink">{question.statement}</p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={() => setPreview((open) => !open)} aria-expanded={preview}>
          {preview ? 'Masquer l’aperçu' : 'Aperçu étudiant'}
        </Button>
      </div>

      <ImagePicker
        hasImage={image !== null}
        disabled={slot.busy !== null}
        onFile={onFile}
        actions={
          image && (
            <Button type="button" variant="ghost" size="sm" disabled={slot.busy !== null} onClick={onRemove}>
              Retirer l’image
            </Button>
          )
        }
      >
        {slot.busy ? (
          <div className="flex items-center gap-(--space-2) typo-body-small text-ink-muted">
            <Spinner className="size-5 text-brand" label="Enregistrement de l’image" />
            {slot.busy === 'upload' ? 'Envoi de l’image…' : 'Retrait de l’image…'}
          </div>
        ) : image ? (
          // Une image (même SVG) affichée par <img> n'exécute aucun script (RIMG-16).
          <img src={image.url} alt={`Image de la question ${index + 1}`} className="h-28 w-auto max-w-full self-start rounded-sm bg-stage-card object-contain" />
        ) : (
          <span className="typo-body-small text-ink-muted">Aucune image pour cette question.</span>
        )}
      </ImagePicker>

      {slot.error && (
        <p role="alert" className="typo-body-small text-danger">
          {slot.error.message}
        </p>
      )}

      {preview && <StudentQuestionPreview question={question} imageUrl={image?.url ?? null} />}
    </li>
  )
}
