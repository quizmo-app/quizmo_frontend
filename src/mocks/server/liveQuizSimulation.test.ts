import { describe, expect, it } from 'vitest'
import type { MessageDirectHttpDto } from '@/features/live-quiz/infrastructure/http/LiveSessionHttpDto'
import { ApiError } from '@/shared/infrastructure/http/ApiError'
import { DEMO_DURATION_SECONDS, LiveQuizSimulation, SIMULATED_PSEUDOS, type Scheduler } from './liveQuizSimulation'

/** Horloge et minuteries manuelles : le test avance le temps à la main. */
function manualClock(): Scheduler & { advance(ms: number): void } {
  let now = 0
  let timers: { at: number; callback: () => void; id: number }[] = []
  let nextId = 1
  return {
    now: () => now,
    setTimeout(callback, ms) {
      const id = nextId++
      timers.push({ at: now + ms, callback, id })
      return id
    },
    clearTimeout(handle) {
      timers = timers.filter((t) => t.id !== handle)
    },
    advance(ms) {
      const target = now + ms
      for (;;) {
        const due = timers.filter((t) => t.at <= target).sort((a, b) => a.at - b.at)[0]
        if (!due) break
        timers = timers.filter((t) => t !== due)
        now = due.at
        due.callback()
      }
      now = target
    },
  }
}

const quiz = { quizId: '3', title: 'Tris', questionCount: 2 }

function setup() {
  const clock = manualClock()
  let seed = 0
  const simulation = new LiveQuizSimulation({ scheduler: clock, random: () => ((seed = (seed * 9301 + 49297) % 233280) / 233280) })
  const session = simulation.launch('c1', quiz)
  const teacher: MessageDirectHttpDto[] = []
  simulation.watch(String(session.idSession), (m) => teacher.push(m))
  return { clock, simulation, id: String(session.idSession), teacher }
}

const status = async (call: () => unknown) => {
  try {
    call()
  } catch (error) {
    return (error as ApiError).status
  }
  return 200
}

describe('simulation de séance (mock QM-19)', () => {
  it('salle d’attente : démarrage refusé sans étudiant, puis les étudiants arrivent', async () => {
    const { clock, simulation, id } = setup()
    expect(await status(() => simulation.start(id))).toBe(409)
    clock.advance(10_000)
    expect(simulation.getSession(id).nbParticipants).toBe(SIMULATED_PSEUDOS.length)
    expect(simulation.start(id).etat).toBe('EN_COURS')
  })

  it('annulation (QM-15) : possible en salle d’attente seulement', async () => {
    const waiting = setup()
    expect(waiting.simulation.cancel(waiting.id).etat).toBe('ANNULEE')
    expect(await status(() => waiting.simulation.start(waiting.id))).toBe(409)

    const started = setup()
    started.clock.advance(10_000)
    started.simulation.start(started.id)
    expect(await status(() => started.simulation.cancel(started.id))).toBe(409)
  })

  it('questions dans l’ordre, pas de relance (RP-10), chrono serveur puis correction (RP-06)', async () => {
    const { clock, simulation, id, teacher } = setup()
    clock.advance(10_000)
    simulation.start(id)
    const [q1, q2] = simulation.outline('3').questions
    expect(await status(() => simulation.startQuestion(id, String(q2.idQuestion)))).toBe(409)
    simulation.startQuestion(id, String(q1.idQuestion))
    expect(teacher.at(-1)?.type).toBe('question:debut')
    expect(await status(() => simulation.startQuestion(id, String(q1.idQuestion)))).toBe(409)
    clock.advance(DEMO_DURATION_SECONDS * 1000)
    const types = teacher.map((m) => m.type)
    expect(types).toContain('compteur:maj')
    expect(types.slice(-2)).toEqual(['question:fin', 'classement:maj'])
    expect(simulation.getSession(id).questionCourante?.etat).toBe('CLOSE')
  })

  it('« Clore maintenant », puis fin de séance et podium (RP-07, RP-14)', () => {
    const { clock, simulation, id, teacher } = setup()
    clock.advance(10_000)
    simulation.start(id)
    for (const q of simulation.outline('3').questions) {
      simulation.startQuestion(id, String(q.idQuestion))
      clock.advance(5_000)
      simulation.closeQuestion(id, String(q.idQuestion))
    }
    const finished = simulation.finish(id)
    expect(finished.etat).toBe('TERMINEE')
    expect(finished.classement.length).toBe(SIMULATED_PSEUDOS.length)
    expect(teacher.at(-1)?.type).toBe('session:fin')
  })

  it('étudiant : une réponse acceptée, doublon et hors délai refusés, résultat à la clôture (RP-02 à RP-04)', () => {
    const clock = manualClock()
    const simulation = new LiveQuizSimulation({ scheduler: clock, random: () => 0.99 })
    const student: MessageDirectHttpDto[] = []
    const { participant } = simulation.connectStudent('42', (m) => student.push(m))
    clock.advance(2_000)
    const opened = student.find((m) => m.type === 'question:debut')!
    const questionId = String(opened.donnees.idQuestion)
    clock.advance(3_000)
    expect(simulation.answer('42', participant, questionId, ['a']).type).toBe('reponse:accuseReception')
    expect(simulation.answer('42', participant, questionId, ['a']).donnees.erreur).toBe('REPONSE_DEJA_ENVOYEE')
    clock.advance(DEMO_DURATION_SECONDS * 1000)
    const result = student.find((m) => m.type === 'question:fin')!
    expect(result.donnees).toMatchObject({ aRepondu: true, estCorrecte: true })
    expect(Number(result.donnees.pointsGagnes)).toBeGreaterThan(500)
    expect(Number(result.donnees.pointsGagnes)).toBeLessThanOrEqual(1000)
    expect(simulation.answer('42', participant, questionId, ['a']).donnees.erreur).toBe('REPONSE_HORS_DELAI')
  })
})
