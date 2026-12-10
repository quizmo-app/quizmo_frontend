import { describe, expect, it } from 'vitest'
import { toQuizDetail, toQuizDuplicateHttpDto, toQuizUpdateHttpDto, type QuizDetailHttpDto } from './QuizHttpDto'

const dto: QuizDetailHttpDto = {
  idQuiz: 7,
  idCours: 3,
  titre: 'Q1',
  mode: 'DIRECT',
  dureeDefaut: 20,
  insertion: { idInsertion: 5, idVersion: 1, apresPage: 3 },
  questions: [
    { idQuestion: 22, ordre: 2, type: 'LIBRE', enonce: 'Capitale ?', duree: 20, configuration: { reponsesAcceptees: ['Paris'], sensibleCasse: true, note: true } },
    { idQuestion: 21, ordre: 1, type: 'QCM', enonce: '1 + 1 ?', duree: 20, configuration: { options: [{ id: 'a', libelle: '2', correcte: true }, { id: 'b', libelle: '3', correcte: false }], choixMultiple: false } },
    { idQuestion: 23, ordre: 3, type: 'RELIER', enonce: 'Associez', duree: 30, configuration: { paires: [{ gauche: 'A', droite: '1' }] } },
  ],
}

describe('GET /api/quiz/{id} → quiz à modifier (CU1.7)', () => {
  it('trie par ordre, garde les identifiants serveur et la position', () => {
    const quiz = toQuizDetail(dto)
    expect(quiz).toMatchObject({ id: '7', courseId: '3', title: 'Q1', defaultDurationSeconds: 20, afterPage: 3 })
    expect(quiz.questions.map((q) => [q.type, q.serverId])).toEqual([
      ['MCQ', '21'],
      ['OPEN', '22'],
      ['PRESERVED', '23'],
    ])
  })
})

describe('PUT /api/quiz/{id}', () => {
  it('envoie idQuestion pour les questions gardées, rien pour les nouvelles, la question « relier » telle quelle', () => {
    const quiz = toQuizDetail(dto)
    const [qcm, libre, relier] = quiz.questions
    if (libre.type !== 'OPEN') throw new Error('LIBRE attendue')
    const body = toQuizUpdateHttpDto({
      title: ' Q1 bis ',
      defaultDurationSeconds: 45,
      questions: [relier, qcm, { ...libre, serverId: undefined, id: 'nouvelle' }],
    })
    expect(body.titre).toBe('Q1 bis')
    expect(body.dureeDefaut).toBe(45)
    expect(body.questions[0]).toEqual({
      idQuestion: 23,
      type: 'RELIER',
      enonce: 'Associez',
      duree: 30,
      configuration: { paires: [{ gauche: 'A', droite: '1' }] },
    })
    expect(body.questions[1]).toMatchObject({ idQuestion: 21, type: 'QCM' })
    expect(body.questions[2]).not.toHaveProperty('idQuestion')
    expect(body.questions[2]).toMatchObject({ type: 'LIBRE', enonce: 'Capitale ?' })
  })
})

describe('POST /api/quiz/{id}/dupliquer (QM-30)', () => {
  it('envoie des entiers, et la page seulement si elle est choisie', () => {
    expect(toQuizDuplicateHttpDto({ targetCourseId: '4', afterPage: null })).toEqual({ idCoursCible: 4 })
    expect(toQuizDuplicateHttpDto({ targetCourseId: '4', afterPage: 2 })).toEqual({ idCoursCible: 4, positionApresPage: 2 })
  })
})

describe('image d’une question relue (QM-26, utilisée par l’aperçu CU1.10)', () => {
  it('garde l’URL relative de l’image, null sans image', () => {
    const quiz = toQuizDetail({
      ...dto,
      questions: [
        { ...dto.questions[1], image: { idMedia: 4, urlRelative: '/api/medias/abc' } },
        { ...dto.questions[0], image: null },
      ],
    })
    const [withImage, without] = quiz.questions
    expect(withImage.type !== 'PRESERVED' && withImage.image).toEqual({ mediaId: '4', url: '/api/medias/abc' })
    expect(without.type !== 'PRESERVED' && without.image).toBeNull()
  })
})
