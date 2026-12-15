/**
 * CU1.7 × QM-26 : images des questions pendant la modification d'un quiz.
 *
 * Les changements d'image restent des brouillons tant que l'enseignant n'enregistre pas : rien n'est
 * envoyé s'il quitte la page ou annule ses modifications. À l'enregistrement, ils partent après le
 * PUT du quiz (une nouvelle question n'a d'identifiant serveur qu'à ce moment-là), une question à la fois
 * (POST /api/questions/{id}/image pour ajouter ou remplacer, DELETE pour retirer).
 * Une question conservée par le PUT garde son identifiant, donc son image : seul ce qui a changé est envoyé.
 */
import type { EditableQuestion } from './Quiz'
import type { QuestionImage } from './QuestionImage'

/** Changement d'image d'une question, en attente d'enregistrement ; sans changement, l'image actuelle est gardée. */
export type ImageChange = { kind: 'replace'; file: File } | { kind: 'remove' }

/** Changements par identifiant local de question. */
export type ImageChanges = Readonly<Record<string, ImageChange>>

/** Image enregistrée d'une question, `null` si elle n'en a pas (ou si son type n'en porte pas ici). */
export function savedImageOf(question: EditableQuestion | undefined): QuestionImage | null {
  if (!question || question.type === 'PRESERVED') return null
  return question.image ?? null
}

/** L'enseignant choisit une image (ajout, ou remplacement de l'image actuelle). */
export function chooseImage(changes: ImageChanges, questionId: string, file: File): ImageChanges {
  return { ...changes, [questionId]: { kind: 'replace', file } }
}

/**
 * « Retirer l'image » : une image enregistrée sera retirée à l'enregistrement ; une image seulement
 * choisie (pas encore envoyée) est simplement oubliée.
 */
export function removeImage(changes: ImageChanges, questionId: string, hasSavedImage: boolean): ImageChanges {
  if (hasSavedImage) return { ...changes, [questionId]: { kind: 'remove' } }
  return forgetImageChange(changes, questionId)
}

/** « Garder l'image actuelle », ou question supprimée du formulaire : plus rien à envoyer pour elle. */
export function forgetImageChange(changes: ImageChanges, questionId: string): ImageChanges {
  if (!(questionId in changes)) return changes
  const next = { ...changes }
  delete next[questionId]
  return next
}

/** Ce que le formulaire montre pour l'image d'une question. */
export type ShownImage =
  | { kind: 'saved'; image: QuestionImage }
  | { kind: 'draft'; file: File; replaces: QuestionImage | null }
  | { kind: 'removed'; image: QuestionImage }
  | { kind: 'none' }

export function shownImage(saved: QuestionImage | null, change: ImageChange | undefined): ShownImage {
  if (change?.kind === 'replace') return { kind: 'draft', file: change.file, replaces: saved }
  if (change?.kind === 'remove' && saved) return { kind: 'removed', image: saved }
  return saved ? { kind: 'saved', image: saved } : { kind: 'none' }
}

/** Un envoi d'image à faire une fois le quiz enregistré. */
export interface ImageOperation {
  /** Identifiant local de la question dans le formulaire envoyé. */
  localId: string
  /** Identifiant local de la même question dans le quiz relu après l'enregistrement. */
  savedId: string
  /** Identifiant serveur de la question, auquel l'image s'attache. */
  serverId: string
  change: ImageChange
}

export interface ImagePlan {
  operations: ImageOperation[]
  /** Questions dont l'image n'a pas pu être rattachée à une question enregistrée (rien n'est envoyé pour elles). */
  unmatched: string[]
}

/**
 * Associe chaque changement d'image à la question enregistrée correspondante.
 * - Question conservée : retrouvée par son identifiant serveur, inchangé par le PUT.
 * - Nouvelle question : retrouvée par sa place, le serveur gardant l'ordre envoyé (comme à la création),
 *   à condition que la question à cette place soit bien une question nouvellement créée.
 * Retirer l'image d'une nouvelle question n'a pas de sens (elle n'en a pas) : ce changement est ignoré.
 */
export function planImageOperations(
  sent: readonly EditableQuestion[],
  saved: readonly EditableQuestion[],
  changes: ImageChanges,
): ImagePlan {
  const keptServerIds = new Set(sent.flatMap((q) => (q.serverId !== undefined ? [q.serverId] : [])))
  const operations: ImageOperation[] = []
  const unmatched: string[] = []

  sent.forEach((question, index) => {
    const change = changes[question.id]
    if (!change || question.type === 'PRESERVED') return
    if (question.serverId === undefined && change.kind === 'remove') return

    const target =
      question.serverId !== undefined
        ? saved.find((candidate) => candidate.serverId === question.serverId)
        : newlyCreatedAt(saved, index, keptServerIds)
    if (!target || target.serverId === undefined) {
      unmatched.push(question.id)
      return
    }
    operations.push({ localId: question.id, savedId: target.id, serverId: target.serverId, change })
  })
  return { operations, unmatched }
}

function newlyCreatedAt(saved: readonly EditableQuestion[], index: number, keptServerIds: Set<string>) {
  const candidate = saved[index]
  if (!candidate || candidate.serverId === undefined || keptServerIds.has(candidate.serverId)) return undefined
  return candidate
}

/** Image enregistrée avec succès pour une question du quiz relu (`null` : image retirée). */
export interface AppliedImage {
  savedId: string
  image: QuestionImage | null
}

/** Reporte sur les questions relues les images que le serveur vient d'accepter. */
export function applyImages(questions: readonly EditableQuestion[], applied: readonly AppliedImage[]): EditableQuestion[] {
  const byId = new Map(applied.map((item) => [item.savedId, item.image]))
  return questions.map((question) =>
    question.type !== 'PRESERVED' && byId.has(question.id) ? { ...question, image: byId.get(question.id) ?? null } : question,
  )
}
