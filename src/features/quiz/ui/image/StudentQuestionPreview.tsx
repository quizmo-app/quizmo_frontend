import type { Question } from '../../domain/Quiz'

const OPTION_TONES = ['bg-accent text-accent-ink', 'bg-brand text-brand-ink', 'bg-success text-success-ink', 'bg-danger text-danger-ink']

/**
 * Aperçu de la question telle que l'étudiant la verra pendant la séance (étape 7 du scénario) :
 * thème « Session live », énoncé, image d'illustration, puis les réponses possibles.
 * Rendu indicatif : l'écran étudiant réel relève de CU2.x.
 */
export function StudentQuestionPreview({ question, imageUrl }: { question: Question; imageUrl: string | null }) {
  return (
    <div data-theme="live" className="rounded-lg bg-surface-100 p-(--space-5) text-ink">
      <span className="typo-label text-accent">Aperçu étudiant</span>
      <p className="mt-(--space-2) typo-h2 text-ink">{question.statement || 'Énoncé de la question'}</p>
      {imageUrl && (
        <div className="mt-(--space-4) flex justify-center rounded-md bg-stage-card p-(--space-2)">
          <img src={imageUrl} alt="Illustration de la question" className="max-h-64 w-auto max-w-full object-contain" />
        </div>
      )}
      {question.type === 'MCQ' ? (
        <ul className="mt-(--space-4) grid grid-cols-1 gap-(--space-2) sm:grid-cols-2">
          {question.options.map((option, index) => (
            <li
              key={option.id}
              className={`rounded-md px-(--space-4) py-(--space-3) typo-button ${OPTION_TONES[index % OPTION_TONES.length]}`}
            >
              {option.label || `Réponse ${index + 1}`}
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-(--space-4) rounded-sm border border-border bg-surface-300 px-(--space-3) py-(--space-2) typo-body text-ink-muted">
          Votre réponse
        </div>
      )}
    </div>
  )
}
