export type QuestionResultType = 'QCM' | 'RELIER' | 'LIBRE'

export interface OptionDistribution {
  optionId: string
  label: string
  count: number
  percentage: number
  /** `null` en mode Sondage (RR-10). */
  correct: boolean | null
}

export interface PairDistribution {
  left: string
  right: string
  percentage: number
}

export interface OpenDistribution {
  answer: string
  count: number
  percentage: number
  /** `null` en mode Sondage ou pour le groupe « Autres ». */
  correct: boolean | null
}

/** Résultats anonymisés d'une question close (QM-21). */
export interface QuestionResults {
  questionId: string
  type: QuestionResultType
  statement: string
  participantCount: number
  responseCount: number
  /** `null` en mode Sondage (RR-10). */
  successRate: number | null
  /** Temps moyen (s) des bonnes réponses, ou `null` (aucune bonne réponse ou Sondage). */
  averageTimeSeconds: number | null
  optionDistribution: OptionDistribution[] | null
  pairDistribution: PairDistribution[] | null
  openDistribution: OpenDistribution[] | null
}

/** Nombre de participants n'ayant pas répondu avant la clôture (RR-01). */
export function nonRespondentCount(results: Pick<QuestionResults, 'participantCount' | 'responseCount'>): number {
  return Math.max(0, results.participantCount - results.responseCount)
}

/** Vrai si la question appartient à un quiz de type Sondage (RR-10). */
export function isSurveyResults(results: Pick<QuestionResults, 'successRate'>): boolean {
  return results.successRate === null
}
