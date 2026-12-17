import { describe, expect, it } from 'vitest'
import { insertableQuizzes, type CourseQuiz } from './Insertion'

const quiz = (id: string, title: string, questionCount: number, afterPage: number | null): CourseQuiz => ({
  id,
  title,
  questionCount,
  afterPage,
})

describe('insertableQuizzes', () => {
  it('ne propose que les quiz qui ne sont pas encore placés dans la version courante', () => {
    const result = insertableQuizzes([quiz('1', 'Placé', 3, 4), quiz('2', 'Libre', 3, null), quiz('3', 'Avant la page 1', 2, 0)])
    expect(result.map((q) => q.id)).toEqual(['2'])
  })

  it('garde un quiz sans question, mais non sélectionnable', () => {
    const [empty] = insertableQuizzes([quiz('1', 'Vide', 0, null)])
    expect(empty.selectable).toBe(false)
  })

  it('trie par titre, sans tenir compte des accents ni de la casse', () => {
    const result = insertableQuizzes([quiz('1', 'tri rapide', 2, null), quiz('2', 'Écriture', 2, null), quiz('3', 'Arbres', 2, null)])
    expect(result.map((q) => q.title)).toEqual(['Arbres', 'Écriture', 'tri rapide'])
  })

  it('renvoie une liste vide quand tous les quiz sont placés', () => {
    expect(insertableQuizzes([quiz('1', 'Placé', 3, 2)])).toEqual([])
  })
})
