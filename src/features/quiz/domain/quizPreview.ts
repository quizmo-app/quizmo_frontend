import type { EditableQuestion, McqQuestion, OpenQuestion } from './Quiz'

/**
 * CU1.10 (QM-27) Prévisualiser un quiz : l'enseignant voit chaque question comme l'étudiant,
 * avec son minuteur, et peut tester une réponse. Tout est local : rien n'est envoyé ni enregistré.
 */

/** Verdict d'une réponse testée dans l'aperçu ; `correct: null` = question non notée. */
export interface PreviewOutcome {
  correct: boolean | null
  /** Ce qui était attendu : identifiants des bonnes options (QCM) ou réponses acceptées (libre). */
  expected: string[]
}

/** QCM : juste si les options cochées sont exactement les bonnes (choix multiple compris). */
export function checkMcqAnswer(question: McqQuestion, choiceIds: string[]): PreviewOutcome {
  const expected = question.options.filter((o) => o.correct).map((o) => o.id)
  const chosen = new Set(choiceIds)
  const correct = chosen.size === expected.length && expected.every((id) => chosen.has(id))
  return { correct, expected }
}

/** Espaces de début et de fin retirés, espaces multiples réduits, sans tenir compte de la casse. */
export function normalizeAnswer(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr')
}

/** Réponse libre : juste si elle correspond à l'une des réponses acceptées ; non notée, tout est accepté. */
export function checkOpenAnswer(question: OpenQuestion, answer: string): PreviewOutcome {
  const expected = question.acceptedAnswers.filter((a) => a.trim().length > 0)
  if (!question.graded) return { correct: null, expected }
  const given = normalizeAnswer(answer)
  return { correct: expected.some((a) => normalizeAnswer(a) === given), expected }
}

export interface PreviewState {
  index: number
  /** Options cochées (QCM). */
  selection: string[]
  /** Réponse saisie (question libre). */
  text: string
  outcome: PreviewOutcome | null
  /** Fin du minuteur de la question affichée, sur l'horloge monotone (`performance.now`). */
  deadline: number
}

export type PreviewEvent =
  | { type: 'GO'; index: number; now: number }
  | { type: 'RESTART'; now: number }
  | { type: 'TOGGLE'; choiceId: string; multiple: boolean }
  | { type: 'TYPE'; text: string }
  | { type: 'SUBMIT'; question: EditableQuestion; now: number }

export function initialPreviewState(questions: EditableQuestion[], now: number): PreviewState {
  return startAt(questions, 0, now)
}

function startAt(questions: EditableQuestion[], index: number, now: number): PreviewState {
  const question = questions[index]
  return { index, selection: [], text: '', outcome: null, deadline: now + (question?.durationSeconds ?? 0) * 1000 }
}

/**
 * R110-06 (fin du minuteur, point à clarifier du cahier) : à 0, l'aperçu fait comme l'écran étudiant,
 * qui n'accepte plus de réponse. Les choix se verrouillent, la bonne réponse s'affiche, et rien ne passe
 * seul à la question suivante. « Relancer le minuteur » rejoue la question.
 */
export function isTimeUp(state: PreviewState, now: number): boolean {
  return state.outcome === null && now >= state.deadline
}

export function previewReducer(questions: EditableQuestion[]) {
  return (state: PreviewState, event: PreviewEvent): PreviewState => {
    switch (event.type) {
      case 'GO': {
        const index = Math.min(Math.max(event.index, 0), questions.length - 1)
        return index === state.index ? state : startAt(questions, index, event.now)
      }
      case 'RESTART':
        return startAt(questions, state.index, event.now)
      case 'TOGGLE': {
        if (state.outcome) return state
        if (!event.multiple) return { ...state, selection: [event.choiceId] }
        const selection = state.selection.includes(event.choiceId)
          ? state.selection.filter((id) => id !== event.choiceId)
          : [...state.selection, event.choiceId]
        return { ...state, selection }
      }
      case 'TYPE':
        return state.outcome ? state : { ...state, text: event.text }
      case 'SUBMIT': {
        if (state.outcome || isTimeUp(state, event.now)) return state
        const { question } = event
        if (question.type === 'MCQ') {
          if (state.selection.length === 0) return state
          return { ...state, outcome: checkMcqAnswer(question, state.selection) }
        }
        if (question.type === 'OPEN') {
          if (state.text.trim().length === 0) return state
          return { ...state, outcome: checkOpenAnswer(question, state.text) }
        }
        return state
      }
    }
  }
}
