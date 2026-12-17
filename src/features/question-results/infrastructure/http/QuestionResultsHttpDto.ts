import type { QuestionResults, QuestionResultType } from '../../domain/QuestionResults'

export interface RepartitionOptionHttpDto {
  idOption: string
  libelle: string
  nombre: number
  pourcentage: number
  correcte: boolean | null
}

export interface RepartitionPaireHttpDto {
  gauche: string
  droite: string
  pourcentage: number
}

export interface RepartitionLibreHttpDto {
  reponse: string
  nombre: number
  pourcentage: number
  correcte: boolean | null
}

/** GET /api/sessions/{idSession}/questions/{idQuestion}/resultats → 200 (QM-21). */
export interface QuestionResultatsHttpDto {
  idQuestion: number
  type: QuestionResultType
  enonce: string
  nbParticipants: number
  nbReponses: number
  tauxReussite: number | null
  tempsMoyen: number | null
  repartitionOptions?: RepartitionOptionHttpDto[] | null
  repartitionPaires?: RepartitionPaireHttpDto[] | null
  repartitionLibre?: RepartitionLibreHttpDto[] | null
}

export function toQuestionResults(dto: QuestionResultatsHttpDto): QuestionResults {
  return {
    questionId: String(dto.idQuestion),
    type: dto.type,
    statement: dto.enonce,
    participantCount: dto.nbParticipants,
    responseCount: dto.nbReponses,
    successRate: dto.tauxReussite,
    averageTimeSeconds: dto.tempsMoyen,
    optionDistribution: dto.repartitionOptions
      ? dto.repartitionOptions.map((o) => ({
          optionId: o.idOption,
          label: o.libelle,
          count: o.nombre,
          percentage: o.pourcentage,
          correct: o.correcte,
        }))
      : null,
    pairDistribution: dto.repartitionPaires
      ? dto.repartitionPaires.map((p) => ({
          left: p.gauche,
          right: p.droite,
          percentage: p.pourcentage,
        }))
      : null,
    openDistribution: dto.repartitionLibre
      ? dto.repartitionLibre.map((l) => ({
          answer: l.reponse,
          count: l.nombre,
          percentage: l.pourcentage,
          correct: l.correcte,
        }))
      : null,
  }
}
