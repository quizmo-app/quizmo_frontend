/**
 * Adaptateur HTTP du port `InsertionRepository` (QM-13) :
 * POST /api/cours/{idCours}/versions/{idVersion}/insertions (app/insertions/router.py), et la liste des
 * quiz du cours pour les choisir par leur titre : GET /api/cours/{idCours}/quiz (app/quizzes/router.py).
 *
 * Le port ne connaît que le cours : l'identifiant de la version courante (`idVersion`, distinct
 * du numéro de version) est relu au préalable via GET /api/cours/{id}.
 * `idQuiz` doit être un entier : un identifiant saisi non numérique est envoyé tel quel et le
 * back-end répond 422 QUIZ_INVALIDE, comme le mock pour un quiz invalide.
 */
import { withAppErrors } from '@/shared/infrastructure/http/ApiError'
import { requestJson } from '@/shared/infrastructure/http/httpClient'
import type { CourseQuiz, Insertion, NewInsertion } from '../../domain/Insertion'
import type { InsertionRepository } from '../../domain/InsertionRepository'

interface CoursVersionHttpDto {
  idVersion: number
}

interface InsertionCreateHttpDto {
  idQuiz: number | string
  apresPage: number
}

/** GET /api/cours/{id}/quiz : `apresPage` est nul quand le quiz n'est pas placé dans la version courante. */
interface QuizResumeHttpDto {
  idQuiz: number
  titre: string
  nbQuestions: number
  apresPage: number | null
}

interface InsertionCreatedHttpDto {
  idInsertion: number
  apresPage: number
  ordre: number
}

export class HttpInsertionRepository implements InsertionRepository {
  listCourseQuizzes(courseId: string): Promise<CourseQuiz[]> {
    return withAppErrors(async () => {
      const list = await requestJson<QuizResumeHttpDto[]>(`/cours/${courseId}/quiz`)
      return list.map((dto) => ({
        id: String(dto.idQuiz),
        title: dto.titre,
        questionCount: dto.nbQuestions,
        afterPage: dto.apresPage ?? null,
      }))
    })
  }

  insertQuiz(courseId: string, insertion: NewInsertion): Promise<Insertion> {
    return withAppErrors(async () => {
      const { idVersion } = await requestJson<CoursVersionHttpDto>(`/cours/${courseId}`)
      const trimmed = insertion.quizId.trim()
      const body: InsertionCreateHttpDto = {
        idQuiz: /^\d+$/.test(trimmed) ? Number(trimmed) : trimmed,
        apresPage: insertion.afterPage,
      }
      const dto = await requestJson<InsertionCreatedHttpDto>(`/cours/${courseId}/versions/${idVersion}/insertions`, {
        method: 'POST',
        json: body,
      })
      return { id: String(dto.idInsertion), quizId: trimmed, afterPage: dto.apresPage, order: dto.ordre }
    })
  }
}
