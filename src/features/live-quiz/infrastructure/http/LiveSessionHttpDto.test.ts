import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/infrastructure/http/ApiError'
import { toLiveError } from '../liveErrors'
import { toAnswerMessage, toLiveEvent, toLiveSession, toOutline } from './LiveSessionHttpDto'

describe('GET /api/sessions/{id} → séance', () => {
  it('traduit l’état et la question courante', () => {
    const session = toLiveSession({
      idSession: 7,
      idQuiz: 3,
      code: '482913',
      lien: '/rejoindre/482913',
      etat: 'EN_COURS',
      nbParticipants: 2,
      nbQuestions: 3,
      questionCourante: { idQuestion: 11, ordre: 1, type: 'QCM', enonce: 'Q1', duree: 20, ouverteLe: '2026-12-10T10:00:00Z', etat: 'CLOSE' },
      classement: [],
    })
    expect(session).toMatchObject({ sessionId: '7', state: 'RUNNING', currentQuestion: { questionId: '11', state: 'CLOSED' } })
  })

  it('GET /api/quiz/{id} → questions dans l’ordre', () => {
    const outline = toOutline({ questions: [{ idQuestion: 12, ordre: 2, type: 'QCM', enonce: 'B' }, { idQuestion: 11, ordre: 1, type: 'QCM', enonce: 'A' }] })
    expect(outline.map((q) => q.questionId)).toEqual(['11', '12'])
  })
})

describe('messages WebSocket → évènements', () => {
  it('question:debut avec image, choix et temps restant (RP-01, RP-12)', () => {
    const event = toLiveEvent({
      type: 'question:debut',
      donnees: {
        idQuestion: 11, ordre: 1, type: 'QCM', enonce: '2 + 2 ?',
        choix: [{ id: 'a', libelle: '4' }, { id: 'b', libelle: '5' }],
        choixMultiple: false, image: { idMedia: 1, urlRelative: '/api/medias/x' },
        duree: 20, ouverteLe: '…', tempsRestant: 17.25,
      },
    })
    expect(event).toEqual({
      type: 'question-started',
      question: {
        questionId: '11', order: 1, type: 'QCM', statement: '2 + 2 ?',
        choices: [{ id: 'a', label: '4' }, { id: 'b', label: '5' }],
        multiple: false, imageUrl: '/api/medias/x', durationSeconds: 20, remainingSeconds: 17.25,
      },
    })
  })

  it('question:fin : répartition pour l’enseignant, résultat pour l’étudiant (RP-06)', () => {
    expect(toLiveEvent({ type: 'question:fin', donnees: { idQuestion: 11, bonneReponse: ['a'], repartition: [{ id: 'a', libelle: '4', correcte: true, nbReponses: 2 }], nbReponses: 2, nbParticipants: 3 } })).toMatchObject({
      type: 'question-ended', distribution: [{ id: 'a', correct: true, count: 2 }], answers: 2, participants: 3,
    })
    expect(toLiveEvent({ type: 'question:fin', donnees: { idQuestion: 11, bonneReponse: ['a'], aRepondu: true, estCorrecte: false, pointsGagnes: 0, scoreTotal: 940 } })).toMatchObject({
      type: 'my-result', poll: false, answered: true, correct: false, points: 0, totalScore: 940,
    })
  })

  it('question:fin d’un sondage : le champ sondage est transmis, sans bonne réponse (QM-24 RB-14)', () => {
    expect(toLiveEvent({ type: 'question:fin', donnees: { idQuestion: 11, sondage: true, bonneReponse: [], repartition: [{ id: 'a', libelle: '4', correcte: false, nbReponses: 2 }], nbReponses: 2, nbParticipants: 3 } })).toMatchObject({
      type: 'question-ended', poll: true, correctChoiceIds: [],
    })
    expect(toLiveEvent({ type: 'question:fin', donnees: { idQuestion: 11, sondage: true, bonneReponse: [], aRepondu: true, estCorrecte: false, pointsGagnes: 0, scoreTotal: 0 } })).toMatchObject({
      type: 'my-result', poll: true, answered: true, points: 0,
    })
  })

  it('compteur, classement, fin de séance, accusé et refus ; un message inconnu est ignoré', () => {
    expect(toLiveEvent({ type: 'compteur:maj', donnees: { idQuestion: 11, nbReponses: 1, nbParticipants: 2 } })).toEqual({ type: 'answer-count', questionId: '11', answers: 1, participants: 2 })
    expect(toLiveEvent({ type: 'classement:maj', donnees: { classement: [{ rang: 1, pseudo: 'Zoé', score: 950 }] } })).toEqual({ type: 'ranking', ranking: [{ rank: 1, pseudo: 'Zoé', score: 950 }] })
    expect(toLiveEvent({ type: 'session:fin', donnees: { classement: [] } })).toEqual({ type: 'session-ended', ranking: [] })
    expect(toLiveEvent({ type: 'reponse:accuseReception', donnees: { idQuestion: 11 } })).toEqual({ type: 'answer-accepted', questionId: '11' })
    expect(toLiveEvent({ type: 'reponse:refusee', donnees: { idQuestion: null, erreur: 'VALIDATION', message: 'Réponse mal formée.' } })).toEqual({ type: 'answer-refused', questionId: null, reason: 'Réponse mal formée.' })
    expect(toLiveEvent({ type: 'inconnu', donnees: {} })).toBeNull()
  })

  it('reponse:envoyer ne transmet que la question et les choix (RP-05)', () => {
    expect(toAnswerMessage('11', ['a'])).toEqual({ type: 'reponse:envoyer', donnees: { idQuestion: 11, choix: ['a'] } })
  })
})

describe('erreurs des routes de séance', () => {
  it('403, 404, salle vide, transition refusée avec le message du serveur (RP-10, RP-11)', () => {
    expect(toLiveError(new ApiError(403, 'ACCES_REFUSE')).code).toBe('LIVE_FORBIDDEN')
    expect(toLiveError(new ApiError(404, 'SESSION_INTROUVABLE')).code).toBe('LIVE_SESSION_NOT_FOUND')
    expect(toLiveError(new ApiError(409, 'AUCUN_PARTICIPANT', 'Aucun étudiant')).code).toBe('LIVE_NO_PARTICIPANT')
    const refused = toLiveError(new ApiError(409, 'SESSION_ETAT_INVALIDE', 'Cette question est déjà en cours ou close.'))
    expect([refused.code, refused.message]).toEqual(['LIVE_ACTION_REFUSED', 'Cette question est déjà en cours ou close.'])
    expect(toLiveError(new ApiError(401, 'NON_AUTHENTIFIE')).code).toBe('UNAUTHENTICATED')
  })
})
