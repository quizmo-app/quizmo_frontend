import type {
  MessageDirectHttpDto,
  SessionQuizHttpDto,
} from '@/features/live-quiz/infrastructure/http/LiveSessionHttpDto'
import { ApiError } from '@/shared/infrastructure/http/ApiError'

/**
 * Faux serveur de séance en direct (mode mock, QM-15 / QM-19) : mêmes règles que app/sessions
 * (questions dans l'ordre, une réponse par participant, réponse tardive refusée, chrono serveur,
 * 500 à 1000 points dégressifs), mêmes formes de messages que le WebSocket. Des étudiants simulés
 * rejoignent la salle d'attente et répondent pendant le chrono.
 */
export interface Scheduler {
  now(): number
  setTimeout(callback: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}

const realScheduler: Scheduler = {
  now: () => Date.now(),
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
}

export const SIMULATED_PSEUDOS = ['Camille', 'Zoé', 'Lucas', 'Inès', 'Hugo', 'Léa']
const POINTS_MIN = 500
const POINTS_MAX = 1000
const JOIN_EVERY_MS = 1500
export const DEMO_DURATION_SECONDS = 20

type Target = 'all' | 'teachers' | number
type Listener = { target: 'teacher' | number; send(message: MessageDirectHttpDto): void }

interface SimQuestion {
  id: number
  order: number
  statement: string
  choices: { id: string; label: string; correct: boolean }[]
  duration: number
}

interface SimAnswer {
  participant: number
  choices: string[]
  correct: boolean
  points: number
}

interface SimSession {
  id: number
  quizId: string
  courseId: string
  code: string
  state: SessionQuizHttpDto['etat']
  participants: { id: number; pseudo: string }[]
  questions: SimQuestion[]
  current: number
  closedUpTo: number
  openedAt: number
  answers: Map<number, SimAnswer[]>
  timers: unknown[]
  listeners: Set<Listener>
  /** Démo étudiante : l'enseignant est simulé, les questions s'enchaînent seules. */
  autoplay: boolean
}

export class LiveQuizSimulation {
  private readonly scheduler: Scheduler
  private readonly random: () => number
  private readonly sessions = new Map<number, SimSession>()
  private nextId = 1
  private nextParticipant = 1

  constructor(options: { scheduler?: Scheduler; random?: () => number } = {}) {
    this.scheduler = options.scheduler ?? realScheduler
    this.random = options.random ?? Math.random
  }

  // ─────────────────────────── Enseignant (REST) ───────────────────────────

  launch(courseId: string, quiz: { quizId: string; title: string; questionCount: number }): SessionQuizHttpDto {
    if (quiz.questionCount <= 0) throw new ApiError(422, 'QUIZ_INVALIDE', 'Ce quiz ne contient aucune question : il ne peut pas être lancé.')
    const active = [...this.sessions.values()].find(
      (s) => s.quizId === quiz.quizId && (s.state === 'SALLE_ATTENTE' || s.state === 'EN_COURS'),
    )
    if (active) return this.describe(active)
    const session = this.create(courseId, quiz, false)
    // Les étudiants simulés rejoignent la salle d'attente un par un.
    SIMULATED_PSEUDOS.forEach((pseudo, index) =>
      this.later(session, (index + 1) * JOIN_EVERY_MS, () => {
        if (session.state === 'SALLE_ATTENTE') session.participants.push({ id: this.nextParticipant++, pseudo })
      }),
    )
    return this.describe(session)
  }

  getSession(sessionId: string): SessionQuizHttpDto {
    return this.describe(this.session(sessionId))
  }

  start(sessionId: string): SessionQuizHttpDto {
    const session = this.session(sessionId)
    if (session.state !== 'SALLE_ATTENTE') throw refused('Ce quiz a déjà démarré, a été annulé ou est terminé.')
    if (session.participants.length === 0) throw new ApiError(409, 'AUCUN_PARTICIPANT', 'Aucun étudiant n’a rejoint le quiz.')
    session.state = 'EN_COURS'
    return this.describe(session)
  }

  /** QM-15 : annulation depuis la salle d'attente ; une fois le quiz démarré, il faut le clôturer. */
  cancel(sessionId: string): SessionQuizHttpDto {
    const session = this.session(sessionId)
    if (session.state !== 'SALLE_ATTENTE') throw refused('Ce quiz a déjà démarré : clôturez-le au lieu de l’annuler.')
    session.state = 'ANNULEE'
    this.stopTimers(session)
    return this.describe(session)
  }

  startQuestion(sessionId: string, questionId: string): SessionQuizHttpDto {
    const session = this.session(sessionId)
    if (session.state !== 'EN_COURS') throw refused('Le quiz n’est pas en cours : démarrez-le depuis la salle d’attente.')
    const question = session.questions.find((q) => String(q.id) === questionId)
    if (!question) throw new ApiError(404, 'QUESTION_INTROUVABLE')
    if (question.order <= session.current) throw refused('Cette question est déjà en cours ou close : elle ne peut pas être relancée.')
    if (this.running(session)) throw refused('Une autre question est en cours : clôturez-la avant d’en démarrer une nouvelle.')
    if (question.order !== session.current + 1) throw refused(`Les questions se jouent dans l’ordre : démarrez d’abord la question ${session.current + 1}.`)
    this.open(session, question)
    return this.describe(session)
  }

  closeQuestion(sessionId: string, questionId: string): SessionQuizHttpDto {
    const session = this.session(sessionId)
    const question = session.questions[session.current - 1]
    if (!question || String(question.id) !== questionId || !this.running(session)) {
      throw refused('Cette question n’est pas en cours : il n’y a rien à clôturer.')
    }
    this.close(session)
    return this.describe(session)
  }

  finish(sessionId: string): SessionQuizHttpDto {
    const session = this.session(sessionId)
    if (session.state !== 'EN_COURS') throw refused('Ce quiz n’est pas en cours.')
    if (this.running(session)) this.close(session)
    if (session.current < session.questions.length) {
      this.open(session, session.questions[session.current])
    } else {
      this.end(session)
    }
    return this.describe(session)
  }

  closeQuiz(sessionId: string): void {
    const session = this.sessions.get(Number(sessionId))
    if (!session) return
    if (session.state === 'SALLE_ATTENTE') session.state = 'ANNULEE'
    else if (session.state === 'EN_COURS') this.end(session)
    this.stopTimers(session)
  }

  watch(sessionId: string, send: (message: MessageDirectHttpDto) => void): () => void {
    const session = this.session(sessionId)
    return this.listen(session, { target: 'teacher', send })
  }

  // ─────────────────────────── Étudiant (démo autonome) ───────────────────────────

  /**
   * Démo de l'écran étudiant : une séance dont l'enseignant est simulé (questions lancées seules).
   * Renvoie l'identifiant de participant de l'étudiant réel.
   */
  connectStudent(sessionId: string, send: (message: MessageDirectHttpDto) => void): { participant: number; stop: () => void } {
    let session = this.sessions.get(Number(sessionId))
    if (!session) {
      session = this.create('demo', { quizId: `demo-${sessionId}`, title: 'Démo', questionCount: 3 }, true)
      this.sessions.delete(session.id)
      session.id = Number(sessionId) || session.id
      this.sessions.set(session.id, session)
      SIMULATED_PSEUDOS.slice(0, 4).forEach((pseudo) => session!.participants.push({ id: this.nextParticipant++, pseudo }))
      session.state = 'EN_COURS'
      this.later(session, 2000, () => this.open(session!, session!.questions[0]))
    }
    const participant = this.nextParticipant++
    session.participants.push({ id: participant, pseudo: 'Vous' })
    const stop = this.listen(session, { target: participant, send })
    return { participant, stop }
  }

  answer(sessionId: string, participant: number, questionId: string, choices: string[]): MessageDirectHttpDto {
    const session = this.session(sessionId)
    const question = session.questions[session.current - 1]
    const refuse = (message: string, code: string): MessageDirectHttpDto => ({
      type: 'reponse:refusee',
      donnees: { idQuestion: Number(questionId), erreur: code, message },
    })
    if (!question || String(question.id) !== questionId || session.closedUpTo >= session.current) {
      if (question && String(question.id) === questionId) return refuse('Le temps est écoulé : votre réponse n’a pas été prise en compte.', 'REPONSE_HORS_DELAI')
      return refuse('Cette question n’est pas ouverte : attendez que l’enseignant la lance.', 'QUESTION_NON_OUVERTE')
    }
    const elapsed = (this.scheduler.now() - session.openedAt) / 1000
    if (elapsed > question.duration) return refuse('Le temps est écoulé : votre réponse n’a pas été prise en compte.', 'REPONSE_HORS_DELAI')
    const answers = session.answers.get(question.id) ?? []
    if (answers.some((a) => a.participant === participant)) {
      return refuse('Vous avez déjà répondu à cette question : seule la première réponse compte.', 'REPONSE_DEJA_ENVOYEE')
    }
    if (choices.length === 0 || choices.some((c) => !question.choices.some((q) => q.id === c))) {
      return refuse('Réponse invalide : choisissez parmi les propositions de la question.', 'CHOIX_INVALIDE')
    }
    this.record(session, question, participant, choices, elapsed)
    return { type: 'reponse:accuseReception', donnees: { idQuestion: question.id } }
  }

  // ─────────────────────────── Interne ───────────────────────────

  private create(courseId: string, quiz: { quizId: string; title: string; questionCount: number }, autoplay: boolean): SimSession {
    const id = this.nextId++
    const session: SimSession = {
      id,
      quizId: quiz.quizId,
      courseId,
      code: String(100000 + Math.floor(this.random() * 900000)),
      state: 'SALLE_ATTENTE',
      participants: [],
      questions: Array.from({ length: quiz.questionCount }, (_, index) => demoQuestion(id, index, quiz.title)),
      current: 0,
      closedUpTo: 0,
      openedAt: 0,
      answers: new Map(),
      timers: [],
      listeners: new Set(),
      autoplay,
    }
    this.sessions.set(id, session)
    return session
  }

  private session(sessionId: string): SimSession {
    const session = this.sessions.get(Number(sessionId))
    if (!session) throw new ApiError(404, 'SESSION_INTROUVABLE')
    return session
  }

  private running(session: SimSession): boolean {
    return session.state === 'EN_COURS' && session.current > 0 && session.closedUpTo < session.current
  }

  private open(session: SimSession, question: SimQuestion): void {
    session.current = question.order
    session.openedAt = this.scheduler.now()
    this.publish(session, [['all', this.questionStart(session)]])
    // Étudiants simulés : la plupart répondent pendant le chrono, plus ou moins vite.
    for (const student of session.participants.filter((p) => p.pseudo !== 'Vous')) {
      if (this.random() > 0.85) continue
      const delay = 1000 + this.random() * (question.duration - 3) * 1000
      const right = this.random() < 0.65
      const choice = (right ? question.choices.find((c) => c.correct) : question.choices.find((c) => !c.correct))!.id
      this.later(session, delay, () => {
        if (session.current !== question.order || !this.running(session)) return
        this.record(session, question, student.id, [choice], (this.scheduler.now() - session.openedAt) / 1000)
      })
    }
    const order = question.order
    this.later(session, question.duration * 1000, () => {
      if (session.current === order && this.running(session)) this.close(session)
    })
  }

  private record(session: SimSession, question: SimQuestion, participant: number, choices: string[], elapsed: number): void {
    const correctIds = question.choices.filter((c) => c.correct).map((c) => c.id)
    const correct = choices.length === correctIds.length && choices.every((c) => correctIds.includes(c))
    const remaining = Math.max(0, question.duration - elapsed)
    const points = correct ? Math.round(POINTS_MIN + ((POINTS_MAX - POINTS_MIN) * remaining) / question.duration) : 0
    const answers = session.answers.get(question.id) ?? []
    answers.push({ participant, choices, correct, points })
    session.answers.set(question.id, answers)
    this.publish(session, [
      ['teachers', { type: 'compteur:maj', donnees: { idQuestion: question.id, nbReponses: answers.length, nbParticipants: session.participants.length } }],
    ])
  }

  private close(session: SimSession): void {
    session.closedUpTo = session.current
    const question = session.questions[session.current - 1]
    const answers = session.answers.get(question.id) ?? []
    const correctIds = question.choices.filter((c) => c.correct).map((c) => c.id)
    const scores = this.scores(session)
    const messages: [Target, MessageDirectHttpDto][] = [
      [
        'teachers',
        {
          type: 'question:fin',
          donnees: {
            idQuestion: question.id,
            bonneReponse: correctIds,
            repartition: question.choices.map((c) => ({
              id: c.id,
              libelle: c.label,
              correcte: c.correct,
              nbReponses: answers.filter((a) => a.choices.includes(c.id)).length,
            })),
            nbReponses: answers.length,
            nbParticipants: session.participants.length,
          },
        },
      ],
    ]
    for (const participant of session.participants) {
      const answer = answers.find((a) => a.participant === participant.id)
      messages.push([
        participant.id,
        {
          type: 'question:fin',
          donnees: {
            idQuestion: question.id,
            bonneReponse: correctIds,
            aRepondu: answer !== undefined,
            estCorrecte: answer?.correct ?? false,
            pointsGagnes: answer?.points ?? 0,
            scoreTotal: scores.get(participant.id) ?? 0,
          },
        },
      ])
    }
    messages.push(['all', { type: 'classement:maj', donnees: { classement: this.ranking(session) } }])
    this.publish(session, messages)

    if (session.autoplay) {
      // Démo étudiante : question suivante après la correction, ou fin de séance.
      this.later(session, 5000, () => {
        if (session.current < session.questions.length) this.open(session, session.questions[session.current])
        else this.end(session)
      })
    }
  }

  private end(session: SimSession): void {
    if (this.running(session)) this.close(session)
    session.state = 'TERMINEE'
    this.publish(session, [['all', { type: 'session:fin', donnees: { classement: this.ranking(session) } }]])
  }

  private scores(session: SimSession): Map<number, number> {
    const scores = new Map(session.participants.map((p) => [p.id, 0]))
    for (const answers of session.answers.values()) {
      for (const answer of answers) scores.set(answer.participant, (scores.get(answer.participant) ?? 0) + answer.points)
    }
    return scores
  }

  /** Classement de compétition : égalité = même rang (1, 2, 2, 4). */
  private ranking(session: SimSession): { rang: number; pseudo: string; score: number }[] {
    const scores = this.scores(session)
    const rows = session.participants
      .map((p) => ({ pseudo: p.pseudo, score: scores.get(p.id) ?? 0 }))
      .sort((a, b) => b.score - a.score || a.pseudo.localeCompare(b.pseudo))
    return rows.map((row) => ({ rang: 1 + rows.filter((other) => other.score > row.score).length, ...row }))
  }

  private questionStart(session: SimSession): MessageDirectHttpDto | null {
    if (!this.running(session)) return null
    const question = session.questions[session.current - 1]
    const elapsed = (this.scheduler.now() - session.openedAt) / 1000
    const remaining = question.duration - elapsed
    if (remaining <= 0) return null
    return {
      type: 'question:debut',
      donnees: {
        idQuestion: question.id,
        ordre: question.order,
        type: 'QCM',
        enonce: question.statement,
        choix: question.choices.map((c) => ({ id: c.id, libelle: c.label })),
        choixMultiple: false,
        image: null,
        duree: question.duration,
        ouverteLe: new Date(session.openedAt).toISOString(),
        tempsRestant: Math.round(remaining * 1000) / 1000,
      },
    }
  }

  private listen(session: SimSession, listener: Listener): () => void {
    session.listeners.add(listener)
    // À la (re)connexion : la question en cours avec son temps restant (RP-12).
    const start = this.questionStart(session)
    if (start) listener.send(start)
    return () => session.listeners.delete(listener)
  }

  private publish(session: SimSession, messages: [Target, MessageDirectHttpDto | null][]): void {
    for (const [target, message] of messages) {
      if (!message) continue
      for (const listener of session.listeners) {
        const reaches =
          target === 'all' || (target === 'teachers' ? listener.target === 'teacher' : listener.target === target)
        if (reaches) listener.send(structuredClone(message))
      }
    }
  }

  private later(session: SimSession, ms: number, callback: () => void): void {
    session.timers.push(this.scheduler.setTimeout(callback, ms))
  }

  private stopTimers(session: SimSession): void {
    session.timers.forEach((handle) => this.scheduler.clearTimeout(handle))
    session.timers = []
  }

  private describe(session: SimSession): SessionQuizHttpDto {
    const question = session.current > 0 ? session.questions[session.current - 1] : null
    return {
      idSession: session.id,
      idQuiz: Number(session.quizId) || 0,
      code: session.code,
      lien: `/rejoindre/${session.code}`,
      etat: session.state,
      nbParticipants: session.participants.length,
      nbQuestions: session.questions.length,
      questionCourante:
        question && session.state === 'EN_COURS'
          ? {
              idQuestion: question.id,
              ordre: question.order,
              type: 'QCM',
              enonce: question.statement,
              duree: question.duration,
              ouverteLe: new Date(session.openedAt).toISOString(),
              etat: session.closedUpTo >= session.current ? 'CLOSE' : 'EN_COURS',
            }
          : null,
      classement: session.state === 'TERMINEE' ? this.ranking(session) : [],
    }
  }

  /** Questions du quiz de la séance (le mock ne relit pas le contenu des quiz). */
  outline(quizId: string): { questions: { idQuestion: number; ordre: number; type: string; enonce: string }[] } {
    const session = [...this.sessions.values()].reverse().find((s) => s.quizId === quizId)
    if (!session) throw new ApiError(404, 'QUIZ_INTROUVABLE')
    return { questions: session.questions.map((q) => ({ idQuestion: q.id, ordre: q.order, type: 'QCM', enonce: q.statement })) }
  }
}

function refused(message: string): ApiError {
  return new ApiError(409, 'SESSION_ETAT_INVALIDE', message)
}

function demoQuestion(sessionId: number, index: number, title: string): SimQuestion {
  const labels = ['Première proposition', 'Deuxième proposition', 'Troisième proposition', 'Quatrième proposition']
  const correct = index % labels.length
  return {
    id: sessionId * 100 + index + 1,
    order: index + 1,
    statement: `Question ${index + 1} de « ${title} »`,
    choices: labels.map((label, i) => ({ id: String.fromCharCode(97 + i), label, correct: i === correct })),
    duration: DEMO_DURATION_SECONDS,
  }
}
