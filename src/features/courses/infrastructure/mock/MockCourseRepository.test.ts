import { beforeEach, describe, expect, it } from 'vitest'
import { SCENARIO_IDS } from '@/mocks/server/fixtures'
import { MockServer } from '@/mocks/server/MockServer'
import { AppError } from '@/shared/domain/AppError'
import { startPresentation } from '@/features/course-presentation/domain/useCases'
import { MockPresentationRepository } from '@/features/course-presentation/infrastructure/mock/MockPresentationRepository'
import { insertionsAfter, moveInsertion, shiftInsertion } from '../../domain/CourseStructure'
import { canRestoreVersion, versionPurgedOnRestore } from '../../domain/CourseVersion'
import { deleteCourse, restoreCourseVersion, saveStructure, updateCourseVersion } from '../../domain/useCases'
import { MockCourseRepository } from './MockCourseRepository'

async function expectCode(promise: Promise<unknown>, code: AppError['code']) {
  await expect(promise).rejects.toSatisfy((e) => e instanceof AppError && e.code === code)
}

describe('QM-17 — gestion des cours (mock)', () => {
  let server: MockServer
  let repository: MockCourseRepository

  beforeEach(() => {
    server = new MockServer({ latencyMs: 0, storage: null })
    repository = new MockCourseRepository(server)
  })

  it('EF-06 : enregistre les positions et refuse une position hors pages', async () => {
    const structure = await repository.getStructure(SCENARIO_IDS.nominal)
    const moved = structure.insertions.map((i) => (i.id === 'q-tri-1' ? { ...i, afterPage: 2 } : i))
    await saveStructure(repository, structure, moved)
    const reloaded = await repository.getStructure(SCENARIO_IDS.nominal)
    expect(reloaded.insertions.find((i) => i.id === 'q-tri-1')?.afterPage).toBe(2)

    await expectCode(
      repository.saveStructure(SCENARIO_IDS.nominal, [{ id: 'q-tri-1', afterPage: 40, order: 1 }]),
      'INVALID_STRUCTURE',
    )
  })

  it('EF-06 : deux quiz réordonnés après la même page sont lancés dans le nouvel ordre', async () => {
    const structure = await repository.getStructure(SCENARIO_IDS.nominal)
    // Page 4 : « Tri par sélection » puis le classement ; on y amène « Tri fusion » et on le remonte en tête.
    let draft = moveInsertion(structure.insertions, 'q-tri-2', 4, structure.pageCount)
    draft = shiftInsertion(draft, 'q-tri-2', -1, structure.pageCount)
    draft = shiftInsertion(draft, 'q-tri-2', -1, structure.pageCount)
    expect(insertionsAfter(draft, 4).map((i) => i.id)).toEqual(['q-tri-2', 'q-tri-1', 'lb-tri-1'])

    await saveStructure(repository, structure, draft)

    const reloaded = await repository.getStructure(SCENARIO_IDS.nominal)
    expect(insertionsAfter(reloaded.insertions, 4).map((i) => i.id)).toEqual(['q-tri-2', 'q-tri-1', 'lb-tri-1'])
    const plan = await startPresentation(new MockPresentationRepository(server), SCENARIO_IDS.nominal)
    const afterPage4 = plan.items.filter((item) => item.kind !== 'course-page' && item.afterPage === 4)
    expect(afterPage4.map((item) => item.title)).toEqual([
      'Tri fusion et tri rapide',
      'Tri par sélection',
      'Classement après le quiz 1',
    ])
  })

  it('cours en séance (verrouillé) : déplacement et suppression refusés', async () => {
    const locked = await repository.getStructure(SCENARIO_IDS.resume)
    expect(locked.locked).toBe(true)
    await expectCode(saveStructure(repository, locked, locked.insertions), 'COURSE_LOCKED')
    await expectCode(
      repository.saveStructure(SCENARIO_IDS.resume, locked.insertions.map(({ id, afterPage, order }) => ({ id, afterPage, order }))),
      'COURSE_LOCKED',
    )
    await expectCode(repository.deleteCourse(SCENARIO_IDS.resume), 'COURSE_LOCKED')
  })

  it('EF-07 : supprime le cours et le retire du tableau de bord', async () => {
    await deleteCourse(repository, { id: SCENARIO_IDS.withoutInsertions, hasActivePresentation: false })
    const ids = (await repository.listMyCourses()).map((c) => c.id)
    expect(ids).not.toContain(SCENARIO_IDS.withoutInsertions)
    await expectCode(repository.getStructure(SCENARIO_IDS.withoutInsertions), 'NOT_FOUND')
  })

  it('refuse l’accès au cours d’un autre enseignant et une session expirée', async () => {
    await expectCode(repository.getStructure(SCENARIO_IDS.otherOwner), 'FORBIDDEN')
    await expectCode(repository.deleteCourse(SCENARIO_IDS.otherOwner), 'FORBIDDEN')
    await server.expireSession()
    await expectCode(repository.listMyCourses(), 'UNAUTHENTICATED')
  })

  it('QM-16 : met à jour la version du cours et signale les insertions déplacées sur la dernière page', async () => {
    const structure = await repository.getStructure(SCENARIO_IDS.nominal)
    const initialVersion = structure.version
    const maxPage = Math.max(...structure.insertions.map((i) => i.afterPage))
    expect(maxPage).toBeGreaterThan(2)

    // Nouveau PDF plus court (2 pages ≈ 160 Ko) → les insertions au-delà de la page 2 sont déplacées
    const shortPdf = new File([new Uint8Array(160 * 1024)], 'cours-v2.pdf', { type: 'application/pdf' })
    const result = await updateCourseVersion(repository, structure, shortPdf)

    expect(result.structure.version).toBe(initialVersion + 1)
    expect(result.structure.pageCount).toBe(2)
    expect(result.alerts.length).toBeGreaterThan(0)
    expect(result.alerts.every((a) => a.newAfterPage === 2)).toBe(true)
    expect(result.structure.insertions.every((i) => i.afterPage <= 2)).toBe(true)

    // Refus si le fichier n'est pas un PDF
    const docx = new File([new Uint8Array(1024)], 'cours.docx', { type: 'application/msword' })
    await expectCode(updateCourseVersion(repository, result.structure, docx), 'INVALID_FORMAT')
  })
})

describe('QM-29 — restaurer une version de cours (mock)', () => {
  let server: MockServer
  let repository: MockCourseRepository

  beforeEach(() => {
    server = new MockServer({ latencyMs: 0, storage: null })
    repository = new MockCourseRepository(server)
  })

  it('RR-01 : restaure v1 sur un cours à 2 versions et crée v3 (RESTAURATION, mêmes pages et placements)', async () => {
    const structure = await repository.getStructure(SCENARIO_IDS.nominal)
    const versions = await repository.listVersions(SCENARIO_IDS.nominal)
    expect(versions.map((v) => v.versionNumber)).toEqual([2, 1])
    const v1 = versions.find((v) => v.versionNumber === 1)!
    expect(versionPurgedOnRestore(versions)).toBeNull()

    const restored = await restoreCourseVersion(repository, structure, v1)
    expect(restored.version).toBe(3)
    expect(restored.origin).toBe('RESTAURATION')
    expect(restored.sourceVersionId).toBe(v1.id)
    expect(restored.pageCount).toBe(v1.pageCount)
    expect(restored.insertions.map((i) => ({ id: i.id, afterPage: i.afterPage }))).toEqual([
      { id: 'q-tri-1', afterPage: 2 },
    ])

    const updatedVersions = await repository.listVersions(SCENARIO_IDS.nominal)
    expect(updatedVersions.map((v) => v.versionNumber)).toEqual([3, 2, 1])
    expect(updatedVersions.find((v) => v.versionNumber === 3)?.isCurrent).toBe(true)
  })

  it('RR-02 / RR-03 / RR-05 / RR-06 : purge au-delà de 3 versions, annule une restauration, conserve le PDF partagé et ne réutilise jamais un numéro', async () => {
    const initial = await repository.getStructure(SCENARIO_IDS.threeVersions)
    const versionsBefore = await repository.listVersions(SCENARIO_IDS.threeVersions)
    expect(versionsBefore.map((v) => v.versionNumber)).toEqual([3, 2, 1])
    expect(versionPurgedOnRestore(versionsBefore)?.versionNumber).toBe(1)

    const v1 = versionsBefore.find((v) => v.versionNumber === 1)!

    // RR-02 : restaurer v1 → v4 courante, v1 purgée → [4, 3, 2]
    const v4Structure = await restoreCourseVersion(repository, initial, v1)
    expect(v4Structure.version).toBe(4)
    expect(v4Structure.origin).toBe('RESTAURATION')
    const afterRr02 = await repository.listVersions(SCENARIO_IDS.threeVersions)
    expect(afterRr02.map((v) => v.versionNumber)).toEqual([4, 3, 2])
    // RR-05 : le PDF de v4 reste consultable bien que v1 ait été purgée
    const page = await server.getPage(SCENARIO_IDS.threeVersions, 4, 1)
    expect(page.url).toContain('data:image/svg+xml')

    // RR-03 : annuler la restauration en restaurant v3 → v5 courante, v2 purgée → [5, 4, 3]
    const v3AfterRr02 = afterRr02.find((v) => v.versionNumber === 3)!
    const v5Structure = await restoreCourseVersion(repository, v4Structure, v3AfterRr02)
    expect(v5Structure.version).toBe(5)
    expect(v5Structure.sourceVersionId).toBe(v3AfterRr02.id)
    expect(v5Structure.pageCount).toBe(v3AfterRr02.pageCount)
    const afterRr03 = await repository.listVersions(SCENARIO_IDS.threeVersions)
    expect(afterRr03.map((v) => v.versionNumber)).toEqual([5, 4, 3])
    // RR-06 : les numéros sont strictement croissants et jamais réutilisés
    expect(new Set(afterRr03.map((v) => v.versionNumber)).size).toBe(3)
  })

  it('RR-04 : la purge d’une version épargne les quiz du cours', async () => {
    const initial = await repository.getStructure(SCENARIO_IDS.threeVersions)
    const versions = await repository.listVersions(SCENARIO_IDS.threeVersions)
    const v1 = versions.find((v) => v.versionNumber === 1)!

    // RR-02 purge v1 (qui portait q-linux-1), puis RR-03 purge v2 (qui portait q-linux-1 et q-linux-2)
    const v4 = await restoreCourseVersion(repository, initial, v1)
    const afterRr02 = await repository.listVersions(SCENARIO_IDS.threeVersions)
    const v3 = afterRr02.find((v) => v.versionNumber === 3)!
    await restoreCourseVersion(repository, v4, v3)

    // q-linux-1 n'est plus dans la version active v5, mais le quiz existe toujours
    const quiz = await server.getQuiz('q-linux-1')
    expect(quiz.id).toBe('q-linux-1')
  })

  it('RR-07 / RR-09 : refuse la version courante (409) et rend la restauration indisponible avec une seule version', async () => {
    const nominal = await repository.getStructure(SCENARIO_IDS.nominal)
    const nominalVersions = await repository.listVersions(SCENARIO_IDS.nominal)
    const current = nominalVersions.find((v) => v.isCurrent)!
    await expectCode(restoreCourseVersion(repository, nominal, current), 'VERSION_ALREADY_CURRENT')
    await expectCode(repository.restoreVersion(SCENARIO_IDS.nominal, current.id), 'VERSION_ALREADY_CURRENT')

    const singleVersions = await repository.listVersions(SCENARIO_IDS.withoutInsertions)
    expect(singleVersions).toHaveLength(1)
    expect(canRestoreVersion(singleVersions[0], singleVersions, false, false)).toBe(false)
    await expectCode(
      repository.restoreVersion(SCENARIO_IDS.withoutInsertions, singleVersions[0].id),
      'VERSION_ALREADY_CURRENT',
    )
  })

  it('RR-10 / RR-11 : gère identifiant mal formé, version d’un autre cours, autre enseignant, cours inconnu, sans jeton et panne serveur', async () => {
    const nominalVersions = await repository.listVersions(SCENARIO_IDS.nominal)
    const otherVersionId = (await repository.listVersions(SCENARIO_IDS.threeVersions))[0].id

    await expectCode(repository.restoreVersion(SCENARIO_IDS.nominal, 'invalide'), 'INVALID_VERSION_ID')
    await expectCode(repository.restoreVersion(SCENARIO_IDS.nominal, otherVersionId), 'VERSION_NOT_FOUND')
    await expectCode(repository.restoreVersion(SCENARIO_IDS.otherOwner, nominalVersions[0].id), 'FORBIDDEN')
    await expectCode(repository.restoreVersion(SCENARIO_IDS.unknown, nominalVersions[0].id), 'NOT_FOUND')
    await expectCode(repository.restoreVersion(SCENARIO_IDS.nominal, 'panne'), 'SERVER_UNAVAILABLE')

    // Aucun changement après les erreurs et la panne simulée (rollback RR-11)
    expect((await repository.listVersions(SCENARIO_IDS.nominal)).map((v) => v.versionNumber)).toEqual([2, 1])

    await server.expireSession()
    await expectCode(repository.restoreVersion(SCENARIO_IDS.nominal, nominalVersions[0].id), 'UNAUTHENTICATED')
  })
})

describe('Retirer un quiz du cours sans le supprimer (mock)', () => {
  let server: MockServer
  let repository: MockCourseRepository

  beforeEach(() => {
    server = new MockServer({ latencyMs: 0, storage: null })
    repository = new MockCourseRepository(server)
  })

  it('retire le quiz du déroulé, le garde dans le cours et renumérote sa page', async () => {
    await repository.removeInsertion(SCENARIO_IDS.nominal, 'q-tri-1')

    const structure = await repository.getStructure(SCENARIO_IDS.nominal)
    expect(structure.insertions.some((i) => i.id === 'q-tri-1')).toBe(false)
    expect(insertionsAfter(structure.insertions, 4).map((i) => [i.id, i.order])).toEqual([['lb-tri-1', 1]])

    const quiz = await server.getQuiz('q-tri-1')
    expect(quiz.titre).toBe('Tri par sélection')
    const quizzes = await server.listCourseQuizzes(SCENARIO_IDS.nominal)
    expect(quizzes.find((q) => q.idQuiz === 'q-tri-1')).toMatchObject({ apresPage: null, nbQuestions: 5 })

    await server.insertQuiz(SCENARIO_IDS.nominal, { idQuiz: 'q-tri-1', apresPage: 2 })
    const reinserted = await repository.getStructure(SCENARIO_IDS.nominal)
    expect(reinserted.insertions.find((i) => i.id === 'q-tri-1')?.afterPage).toBe(2)
  })

  it('refuse un emplacement inconnu, et un cours en séance', async () => {
    await expectCode(repository.removeInsertion(SCENARIO_IDS.nominal, 'inconnu'), 'NOT_FOUND')
    await expectCode(repository.removeInsertion(SCENARIO_IDS.resume, 'q-osi-1'), 'COURSE_LOCKED')
  })
})
