import { describe, expect, it } from 'vitest'
import type { EditableQuestion, McqQuestion, OpenQuestion, PreservedQuestion } from './Quiz'
import type { QuestionImage } from './QuestionImage'
import {
  applyImages,
  chooseImage,
  forgetImageChange,
  planImageOperations,
  removeImage,
  savedImageOf,
  shownImage,
  type ImageChanges,
} from './quizImageEditing'

// Le domaine ne lit que l'objet : pas besoin d'un vrai fichier.
const file = (name: string) => ({ name, size: 1024 }) as File

const photo: QuestionImage = { mediaId: '7', url: '/api/medias/aaa' }

const mcq = (id: string, fields: Partial<McqQuestion> = {}): McqQuestion => ({
  id,
  serverId: id,
  type: 'MCQ',
  statement: `Question ${id}`,
  durationSeconds: 20,
  allowMultiple: false,
  options: [
    { id: 'a', label: 'Oui', correct: true },
    { id: 'b', label: 'Non', correct: false },
  ],
  ...fields,
})

/** Question ajoutée pendant la modification : identifiant local, pas encore d'identifiant serveur. */
const fresh = (id: string): OpenQuestion => ({
  id,
  type: 'OPEN',
  statement: `Nouvelle ${id}`,
  durationSeconds: 20,
  graded: false,
  acceptedAnswers: [],
})

const preserved = (id: string): PreservedQuestion => ({
  id,
  serverId: id,
  type: 'PRESERVED',
  kindLabel: 'Points à relier',
  statement: 'Relier',
  durationSeconds: 20,
  payload: {},
})

describe('changements d’image en brouillon (CU1.7 × QM-26)', () => {
  it('choisir une image prépare un remplacement, sans rien envoyer', () => {
    const changes = chooseImage({}, '11', file('a.png'))
    expect(changes['11']).toEqual({ kind: 'replace', file: file('a.png') })
  })

  it('retirer une image enregistrée la marque à retirer à l’enregistrement', () => {
    const changes = removeImage(chooseImage({}, '11', file('a.png')), '11', true)
    expect(changes['11']).toEqual({ kind: 'remove' })
  })

  it('retirer une image seulement choisie l’oublie : il n’y a rien à retirer sur le serveur', () => {
    const changes = removeImage(chooseImage({}, 'local-1', file('a.png')), 'local-1', false)
    expect(changes).toEqual({})
  })

  it('« Garder l’image actuelle » annule le changement, sans toucher aux autres questions', () => {
    const changes: ImageChanges = { '11': { kind: 'remove' }, '12': { kind: 'replace', file: file('b.png') } }
    expect(forgetImageChange(changes, '11')).toEqual({ '12': changes['12'] })
    expect(forgetImageChange(changes, 'inconnue')).toBe(changes)
  })

  it('montre l’image enregistrée, le brouillon qui la remplace, ou son retrait à venir', () => {
    expect(shownImage(photo, undefined)).toEqual({ kind: 'saved', image: photo })
    expect(shownImage(null, undefined)).toEqual({ kind: 'none' })
    expect(shownImage(photo, { kind: 'replace', file: file('a.png') })).toEqual({
      kind: 'draft',
      file: file('a.png'),
      replaces: photo,
    })
    expect(shownImage(null, { kind: 'replace', file: file('a.png') })).toMatchObject({ kind: 'draft', replaces: null })
    expect(shownImage(photo, { kind: 'remove' })).toEqual({ kind: 'removed', image: photo })
    expect(shownImage(null, { kind: 'remove' })).toEqual({ kind: 'none' })
  })

  it('lit l’image enregistrée d’une question (aucune pour un type non modifiable ici)', () => {
    expect(savedImageOf(mcq('11', { image: photo }))).toBe(photo)
    expect(savedImageOf(mcq('11'))).toBeNull()
    expect(savedImageOf(preserved('13'))).toBeNull()
    expect(savedImageOf(undefined)).toBeNull()
  })
})

describe('planImageOperations : à quelle question enregistrée envoyer chaque image', () => {
  it('une question conservée est retrouvée par son identifiant serveur, même déplacée', () => {
    const sent: EditableQuestion[] = [mcq('12'), mcq('11')]
    const saved: EditableQuestion[] = [mcq('12'), mcq('11')]
    const plan = planImageOperations(sent, saved, { '11': { kind: 'remove' } })
    expect(plan).toEqual({
      operations: [{ localId: '11', savedId: '11', serverId: '11', change: { kind: 'remove' } }],
      unmatched: [],
    })
  })

  it('une nouvelle question est retrouvée par sa place dans le quiz enregistré', () => {
    const sent: EditableQuestion[] = [mcq('11'), fresh('local-1'), mcq('12'), fresh('local-2')]
    const saved: EditableQuestion[] = [mcq('11'), mcq('30'), mcq('12'), mcq('31')]
    const changes: ImageChanges = {
      'local-1': { kind: 'replace', file: file('a.png') },
      'local-2': { kind: 'replace', file: file('b.png') },
      '12': { kind: 'replace', file: file('c.png') },
    }
    const plan = planImageOperations(sent, saved, changes)
    expect(plan.unmatched).toEqual([])
    expect(plan.operations.map(({ localId, serverId }) => [localId, serverId])).toEqual([
      ['local-1', '30'],
      ['12', '12'],
      ['local-2', '31'],
    ])
  })

  it('ne rattache jamais une nouvelle image à une question conservée si l’ordre relu diffère', () => {
    const sent: EditableQuestion[] = [fresh('local-1'), mcq('11')]
    // Le serveur aurait relu les questions dans un autre ordre : la place 0 est une question conservée.
    const saved: EditableQuestion[] = [mcq('11'), mcq('30')]
    const plan = planImageOperations(sent, saved, { 'local-1': { kind: 'replace', file: file('a.png') } })
    expect(plan).toEqual({ operations: [], unmatched: ['local-1'] })
  })

  it('signale une question conservée absente du quiz relu', () => {
    const plan = planImageOperations([mcq('11')], [], { '11': { kind: 'replace', file: file('a.png') } })
    expect(plan).toEqual({ operations: [], unmatched: ['11'] })
  })

  it('ignore les questions supprimées, sans changement, ou d’un type sans image ici', () => {
    const sent: EditableQuestion[] = [mcq('11'), preserved('13')]
    const saved: EditableQuestion[] = [mcq('11'), preserved('13')]
    const changes: ImageChanges = {
      '12': { kind: 'replace', file: file('a.png') }, // question retirée du formulaire
      '13': { kind: 'replace', file: file('b.png') },
    }
    expect(planImageOperations(sent, saved, changes)).toEqual({ operations: [], unmatched: [] })
  })

  it('n’envoie aucun retrait pour une nouvelle question', () => {
    const plan = planImageOperations([fresh('local-1')], [mcq('30')], { 'local-1': { kind: 'remove' } })
    expect(plan).toEqual({ operations: [], unmatched: [] })
  })
})

describe('applyImages', () => {
  it('reporte les images acceptées, et leur retrait, sur les questions relues', () => {
    const other: QuestionImage = { mediaId: '8', url: '/api/medias/bbb' }
    const questions: EditableQuestion[] = [mcq('11', { image: photo }), mcq('12'), preserved('13'), mcq('14', { image: photo })]
    const result = applyImages(questions, [
      { savedId: '11', image: null },
      { savedId: '12', image: other },
      { savedId: '13', image: other },
    ])
    expect(savedImageOf(result[0])).toBeNull()
    expect(savedImageOf(result[1])).toEqual(other)
    expect(result[2]).toBe(questions[2])
    expect(result[3]).toBe(questions[3])
  })
})
