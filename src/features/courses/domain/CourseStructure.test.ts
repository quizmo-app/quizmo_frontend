import { describe, expect, it } from 'vitest'
import {
  canShift,
  findMisplacedInsertions,
  hasPlacementChanges,
  insertionsAfter,
  moveInsertion,
  shiftInsertion,
  toPlacements,
  withoutQuiz,
  type Insertion,
} from './CourseStructure'

const quiz = (id: string, afterPage: number, order = 1): Insertion => ({
  id,
  kind: 'quiz',
  title: id,
  questionCount: 3,
  afterPage,
  order,
})

describe('moveInsertion', () => {
  it('place l’insertion en dernière position de la page cible', () => {
    const list = [quiz('a', 2), quiz('b', 4, 1), quiz('c', 4, 2)]
    const moved = moveInsertion(list, 'a', 4, 10)
    expect(insertionsAfter(moved, 4).map((i) => i.id)).toEqual(['b', 'c', 'a'])
    expect(insertionsAfter(moved, 4).map((i) => i.order)).toEqual([1, 2, 3])
  })

  it('borne la page cible entre 1 et N (CU1.7 R17-10)', () => {
    expect(moveInsertion([quiz('a', 2)], 'a', 99, 5)[0].afterPage).toBe(5)
    expect(moveInsertion([quiz('a', 2)], 'a', 0, 5)[0].afterPage).toBe(1)
    expect(moveInsertion([quiz('a', 2)], 'a', -3, 5)[0].afterPage).toBe(1)
  })

  it('déplace le quiz de la page 3 à la page 5 (CU1.7 R17-09)', () => {
    const moved = moveInsertion([quiz('q1', 3), quiz('q2', 8)], 'q1', 5, 10)
    expect(insertionsAfter(moved, 5).map((i) => i.id)).toEqual(['q1'])
    expect(insertionsAfter(moved, 3)).toEqual([])
  })
})

describe('shiftInsertion', () => {
  it('échange avec la voisine sur la même page', () => {
    const list = [quiz('a', 3, 1), quiz('b', 3, 2)]
    expect(insertionsAfter(shiftInsertion(list, 'b', -1, 5), 3).map((i) => i.id)).toEqual(['b', 'a'])
  })

  it('passe à la page précédente (en fin) ou suivante (en tête) aux extrémités', () => {
    const list = [quiz('a', 2, 1), quiz('b', 3, 1), quiz('c', 3, 2)]
    expect(insertionsAfter(shiftInsertion(list, 'b', -1, 5), 2).map((i) => i.id)).toEqual(['a', 'b'])
    const forward = shiftInsertion(list, 'a', 1, 5)
    expect(insertionsAfter(forward, 3).map((i) => i.id)).toEqual(['a', 'b', 'c'])
  })

  it('ne sort pas des positions 1..N', () => {
    const list = [quiz('a', 1)]
    expect(shiftInsertion(list, 'a', -1, 5)).toBe(list)
    const last = [quiz('z', 5)]
    expect(shiftInsertion(last, 'z', 1, 5)).toBe(last)
  })
})

describe('ordre des insertions d’une même page', () => {
  it('inverse deux quiz après la même page : nouvel ordre envoyé et modification détectée', () => {
    const saved = [quiz('a', 3, 1), quiz('b', 3, 2), quiz('c', 5, 1)]
    const reordered = shiftInsertion(saved, 'b', -1, 5)
    expect(toPlacements(reordered)).toEqual([
      { id: 'b', afterPage: 3, order: 1 },
      { id: 'a', afterPage: 3, order: 2 },
      { id: 'c', afterPage: 5, order: 1 },
    ])
    expect(hasPlacementChanges(saved, reordered)).toBe(true)
    // Revenir à l'ordre d'origine annule la modification.
    expect(hasPlacementChanges(saved, shiftInsertion(reordered, 'a', -1, 5))).toBe(false)
  })

  it('↓ échange aussi sans changer de page', () => {
    const list = [quiz('a', 3, 1), quiz('b', 3, 2), quiz('c', 3, 3)]
    const moved = shiftInsertion(list, 'a', 1, 5)
    expect(insertionsAfter(moved, 3).map((i) => i.id)).toEqual(['b', 'a', 'c'])
    expect(moved.every((i) => i.afterPage === 3)).toBe(true)
  })

  it('aux bornes du cours, ↑/↓ restent actifs tant qu’une voisine est sur la même page', () => {
    const first = [quiz('a', 1, 1), quiz('b', 1, 2)]
    expect(canShift(first, 'a', -1, 5)).toBe(false)
    expect(canShift(first, 'b', -1, 5)).toBe(true)
    const last = [quiz('y', 5, 1), quiz('z', 5, 2)]
    expect(canShift(last, 'y', 1, 5)).toBe(true)
    expect(canShift(last, 'z', 1, 5)).toBe(false)
  })

  it('toPlacements renumérote 1..n par page, même si les ordres enregistrés ont des trous', () => {
    expect(toPlacements([quiz('a', 2, 7), quiz('b', 2, 3)]).map((p) => [p.id, p.order])).toEqual([
      ['b', 1],
      ['a', 2],
    ])
  })
})

describe('contrôles de la structure', () => {
  it('détecte les modifications de position', () => {
    const saved = [quiz('a', 2)]
    expect(hasPlacementChanges(saved, [quiz('a', 2)])).toBe(false)
    expect(hasPlacementChanges(saved, [quiz('a', 3)])).toBe(true)
  })

  it('signale les insertions hors des positions 1..N (page 0, puis page 11 sur 10)', () => {
    expect(
      findMisplacedInsertions([quiz('a', -1), quiz('z', 0), quiz('b', 3), quiz('c', 7)], 5).map((i) => i.id),
    ).toEqual(['a', 'z', 'c'])
    expect(findMisplacedInsertions([quiz('q1', 11)], 10).map((i) => i.id)).toEqual(['q1'])
  })

  it('retire le quiz supprimé, et lui seul (CU1.7 R17-11)', () => {
    const list = [{ ...quiz('i1', 3), quizId: '1' }, { ...quiz('i2', 8), quizId: '2' }, { ...quiz('lb', 8, 2), kind: 'leaderboard' as const }]
    expect(withoutQuiz(list, '2').map((i) => i.id)).toEqual(['i1', 'lb'])
  })
})
