import { describe, expect, it } from 'vitest'
import { shuffleChoices } from './choiceOrder'

const CHOICES = ['a', 'b', 'c', 'd']

describe('shuffleChoices', () => {
  it('garde tous les choix, sans en perdre ni en dupliquer', () => {
    expect([...shuffleChoices(CHOICES, 'jeton:q1')].sort()).toEqual(CHOICES)
  })

  it('ne modifie pas la liste reçue', () => {
    const choices = [...CHOICES]
    shuffleChoices(choices, 'jeton:q1')
    expect(choices).toEqual(CHOICES)
  })

  it('donne toujours le même ordre pour la même graine (reconnexion)', () => {
    expect(shuffleChoices(CHOICES, 'jeton:q1')).toEqual(shuffleChoices(CHOICES, 'jeton:q1'))
  })

  it('varie l’ordre d’un étudiant à l’autre', () => {
    const orders = new Set(
      Array.from({ length: 50 }, (_, i) => shuffleChoices(CHOICES, `jeton-${i}:q1`).join('')),
    )
    expect(orders.size).toBeGreaterThan(10)
  })

  it('accepte une liste vide ou d’un seul choix', () => {
    expect(shuffleChoices([], 'x')).toEqual([])
    expect(shuffleChoices(['a'], 'x')).toEqual(['a'])
  })
})
