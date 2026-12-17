import { describe, expect, it } from 'vitest'
import { AppError } from '@/shared/domain/AppError'
import type { LiveEvent, LiveQuestion, LiveSession } from './LiveSession'
import { initialPilotState, pilotReducer, type PilotEvent, type PilotState } from './pilotMachine'

const session = (fields: Partial<LiveSession> = {}): LiveSession => ({
  sessionId: '7',
  quizId: '3',
  code: '123456',
  joinPath: '/rejoindre/123456',
  state: 'RUNNING',
  participantCount: 2,
  questionCount: 3,
  currentQuestion: null,
  ranking: [],
  ...fields,
})

const question = (id: string, order: number): LiveQuestion => ({
  questionId: id,
  order,
  type: 'QCM',
  statement: `Question ${order}`,
  choices: [
    { id: 'a', label: 'Oui' },
    { id: 'b', label: 'Non' },
  ],
  multiple: false,
  imageUrl: null,
  durationSeconds: 20,
  remainingSeconds: 20,
})

const live = (event: LiveEvent, now = 0): PilotEvent => ({ type: 'LIVE_EVENT', event, now })
const run = (events: PilotEvent[], from: PilotState = initialPilotState) => events.reduce(pilotReducer, from)

const ended: LiveEvent = {
  type: 'question-ended',
  questionId: '11',
  poll: false,
  correctChoiceIds: ['a'],
  distribution: [
    { id: 'a', label: 'Oui', correct: true, count: 1 },
    { id: 'b', label: 'Non', correct: false, count: 1 },
  ],
  answers: 2,
  participants: 2,
}

describe('pilotage d’une question (QM-19)', () => {
  it('salle d’attente, puis question 1 à démarrer', () => {
    expect(run([{ type: 'SESSION_SYNCED', session: session({ state: 'WAITING' }) }]).phase).toBe('waiting')
    const ready = run([{ type: 'SESSION_SYNCED', session: session() }])
    expect(ready).toMatchObject({ phase: 'ready', nextOrder: 1, closed: null })
  })

  it('question:debut ouvre la question avec le chrono serveur (RP-01, RP-05)', () => {
    const state = run([{ type: 'SESSION_SYNCED', session: session() }, live({ type: 'question-started', question: { ...question('11', 1), remainingSeconds: 18.5 } }, 1_000)])
    expect(state).toMatchObject({ phase: 'running', deadline: 19_500, answers: 0, participants: 2 })
  })

  it('compteur:maj met à jour le compteur de la question en cours seulement (RP-02)', () => {
    const running = run([{ type: 'SESSION_SYNCED', session: session() }, live({ type: 'question-started', question: question('11', 1) })])
    expect(run([live({ type: 'answer-count', questionId: '11', answers: 1, participants: 2 })], running)).toMatchObject({ answers: 1 })
    expect(run([live({ type: 'answer-count', questionId: '99', answers: 5, participants: 5 })], running)).toMatchObject({ answers: 0 })
  })

  it('question:fin affiche la correction, puis classement:maj le classement (RP-06, RP-09)', () => {
    const state = run([
      { type: 'SESSION_SYNCED', session: session() },
      live({ type: 'question-started', question: question('11', 1) }),
      live(ended),
      live({ type: 'ranking', ranking: [{ rank: 1, pseudo: 'Zoé', score: 950 }] }),
    ])
    expect(state).toMatchObject({ phase: 'ready', nextOrder: 2, closed: { questionId: '11', order: 1 } })
    if (state.phase !== 'ready') return
    expect(state.results?.correctChoiceIds).toEqual(['a'])
    expect(state.ranking).toEqual([{ rank: 1, pseudo: 'Zoé', score: 950 }])
  })

  it('sondage : les résultats sont marqués comme tels, sans bonne réponse (QM-24 RB-14)', () => {
    const state = run([
      { type: 'SESSION_SYNCED', session: session() },
      live({ type: 'question-started', question: question('11', 1) }),
      live({ ...ended, poll: true, correctChoiceIds: [], distribution: ended.type === 'question-ended' ? ended.distribution.map((t) => ({ ...t, correct: false })) : [] }),
    ])
    if (state.phase !== 'ready') throw new Error(state.phase)
    expect(state.results).toMatchObject({ poll: true, correctChoiceIds: [] })
    expect(state.ranking).toEqual([])
  })

  it('la réponse de « Clore » peut arriver avant ou après question:fin (RP-07)', () => {
    const running = run([{ type: 'SESSION_SYNCED', session: session() }, live({ type: 'question-started', question: question('11', 1) })])
    const closed = session({
      currentQuestion: { questionId: '11', order: 1, type: 'QCM', statement: 'Question 1', durationSeconds: 20, state: 'CLOSED' },
    })
    const restFirst = run([{ type: 'SESSION_SYNCED', session: closed }, live(ended)], running)
    const eventFirst = run([live(ended), { type: 'SESSION_SYNCED', session: closed }], running)
    for (const state of [restFirst, eventFirst]) {
      expect(state).toMatchObject({ phase: 'ready', nextOrder: 2 })
      if (state.phase === 'ready') expect(state.results?.answers).toBe(2)
    }
  })

  it('rechargement pendant une question : reprise, puis question renvoyée avec le temps restant (RP-12)', () => {
    const resuming = run([
      {
        type: 'SESSION_SYNCED',
        session: session({ currentQuestion: { questionId: '12', order: 2, type: 'QCM', statement: 'Q2', durationSeconds: 20, state: 'RUNNING' } }),
      },
    ])
    expect(resuming).toMatchObject({ phase: 'resuming', order: 2 })
    expect(run([live({ type: 'question-started', question: { ...question('12', 2), remainingSeconds: 7 } }, 100)], resuming)).toMatchObject({
      phase: 'running',
      deadline: 7_100,
    })
  })

  it('session:fin donne le podium (RP-14), un échec de lancement est affiché', () => {
    const finished = run([
      { type: 'SESSION_SYNCED', session: session() },
      live({ type: 'session-ended', ranking: [{ rank: 1, pseudo: 'Zoé', score: 1900 }] }),
    ])
    expect(finished).toMatchObject({ phase: 'finished', ranking: [{ pseudo: 'Zoé' }] })
    expect(run([{ type: 'LOAD_FAILED', error: new AppError('LIVE_FORBIDDEN') }]).phase).toBe('failed')
  })
})
