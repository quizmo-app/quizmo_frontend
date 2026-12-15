import { describe, expect, it } from 'vitest'
import { toCourseStructure, toCourseVersion, toPositionsHttpDto } from './CourseHttpDto'

describe('QM-29 — mapping DTO HTTP des versions et restaurations', () => {
  it('mappe CoursDetail enrichi avec origine et idVersionSource', () => {
    const structure = toCourseStructure(
      {
        idCours: 12,
        titre: 'Algorithmique',
        version: 4,
        idVersion: 44,
        nbPages: 6,
        origine: 'RESTAURATION',
        idVersionSource: 11,
        insertions: [
          { idInsertion: 7, type: 'QUIZ', idQuiz: 99, titre: 'Q1', apresPage: 2, ordre: 1 },
        ],
      },
      [{ idQuiz: 99, titre: 'Q1', nbQuestions: 5, apresPage: 2 }],
    )

    expect(structure.courseId).toBe('12')
    expect(structure.versionId).toBe('44')
    expect(structure.version).toBe(4)
    expect(structure.origin).toBe('RESTAURATION')
    expect(structure.sourceVersionId).toBe('11')
    expect(structure.insertions[0].questionCount).toBe(5)
  })

  it('mappe une version HTTP vers CourseVersion avec valeurs par défaut sûres', () => {
    const imported = toCourseVersion({
      idVersion: 10,
      version: 1,
      nbPages: 8,
      estCourante: false,
    })
    expect(imported).toEqual({
      id: '10',
      versionNumber: 1,
      pageCount: 8,
      isCurrent: false,
      origin: 'IMPORT',
      sourceVersionId: null,
      quizCount: undefined,
      createdAt: undefined,
    })

    const restored = toCourseVersion({
      idVersion: 24,
      version: 4,
      nbPages: 8,
      estCourante: true,
      origine: 'RESTAURATION',
      idVersionSource: 10,
      nbQuiz: 2,
      dateCreation: '2026-12-03T10:00:00Z',
    })
    expect(restored.origin).toBe('RESTAURATION')
    expect(restored.sourceVersionId).toBe('10')
    expect(restored.quizCount).toBe(2)
    expect(restored.createdAt?.toISOString()).toBe('2026-12-03T10:00:00.000Z')
  })
})

describe('EF-06 — corps de PUT /api/cours/{id}/structure', () => {
  it('envoie l’ordre de chaque insertion sur sa page, pour que la présentation le suive', () => {
    expect(
      toPositionsHttpDto([
        { id: '12', afterPage: 4, order: 1 },
        { id: '7', afterPage: 4, order: 2 },
      ]),
    ).toEqual([
      { idInsertion: 12, apresPage: 4, ordre: 1 },
      { idInsertion: 7, apresPage: 4, ordre: 2 },
    ])
  })
})
