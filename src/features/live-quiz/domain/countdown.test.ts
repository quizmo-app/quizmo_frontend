import { describe, expect, it } from 'vitest'
import { deadlineFrom, elapsedRatio, secondsLeft } from './countdown'

describe('compte à rebours (RP-05 : le serveur fait foi)', () => {
  it('l’échéance vient du temps restant envoyé par le serveur, pas de l’heure du téléphone', () => {
    const deadline = deadlineFrom(12.4, 1_000)
    expect(deadline).toBe(13_400)
    expect(secondsLeft(deadline, 1_000)).toBe(13)
    expect(secondsLeft(deadline, 13_399)).toBe(1)
    expect(secondsLeft(deadline, 13_400)).toBe(0)
    expect(secondsLeft(deadline, 20_000)).toBe(0)
  })

  it('un temps restant négatif donne une échéance immédiate', () => {
    expect(deadlineFrom(-3, 500)).toBe(500)
  })

  it('part du temps écoulée pour la barre', () => {
    const deadline = deadlineFrom(20, 0)
    expect(elapsedRatio(deadline, 20, 0)).toBe(0)
    expect(elapsedRatio(deadline, 20, 10_000)).toBe(0.5)
    expect(elapsedRatio(deadline, 20, 30_000)).toBe(1)
  })
})
