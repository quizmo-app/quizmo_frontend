import { describe, expect, it } from 'vitest'
import { validateDuplication } from './quizDuplication'

const c2 = { courseId: '2', title: 'C2', pageCount: 5 }

describe('validateDuplication (QM-30)', () => {
  it('sans page choisie, le serveur place la copie (RDUP-01, RDUP-03)', () => {
    expect(validateDuplication({ targetCourseId: '2', afterPage: null }, c2)).toBeNull()
  })

  it('accepte une page du cours cible (RDUP-02)', () => {
    expect(validateDuplication({ targetCourseId: '2', afterPage: 2 }, c2)).toBeNull()
    expect(validateDuplication({ targetCourseId: '2', afterPage: 5 }, c2)).toBeNull()
  })

  it('refuse une page absente du cours cible (RDUP-13 : 50 sur 5 pages)', () => {
    expect(validateDuplication({ targetCourseId: '2', afterPage: 50 }, c2)).toBe('POSITION_INVALID')
    expect(validateDuplication({ targetCourseId: '2', afterPage: 0 }, c2)).toBe('POSITION_INVALID')
  })

  it('refuse un cours cible inconnu', () => {
    expect(validateDuplication({ targetCourseId: '9999', afterPage: null }, undefined)).toBe('TARGET_COURSE_NOT_FOUND')
  })
})
