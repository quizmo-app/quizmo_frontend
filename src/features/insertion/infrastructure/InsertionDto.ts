import type { CourseQuiz, Insertion, NewInsertion } from '../domain/Insertion'

/** Contrat attendu de POST /cours/{idCours}/versions/{idVersion}/insertions (QM-13, hypothèse). */
export interface NewInsertionDto {
  idQuiz: string
  apresPage: number
}

export function toNewInsertionDto(insertion: NewInsertion): NewInsertionDto {
  return { idQuiz: insertion.quizId, apresPage: insertion.afterPage }
}

export interface InsertionResponseDto {
  idInsertion: string
  apresPage: number
  ordre: number
}

export function toInsertion(dto: InsertionResponseDto, quizId: string): Insertion {
  return { id: dto.idInsertion, quizId, afterPage: dto.apresPage, order: dto.ordre }
}

/** Résumé d'un quiz du cours, comme GET /api/cours/{id}/quiz (`apresPage` nul : pas placé dans la version courante). */
export interface CourseQuizDto {
  idQuiz: string
  titre: string
  nbQuestions: number
  apresPage: number | null
}

export function toCourseQuiz(dto: CourseQuizDto): CourseQuiz {
  return { id: dto.idQuiz, title: dto.titre, questionCount: dto.nbQuestions, afterPage: dto.apresPage }
}
