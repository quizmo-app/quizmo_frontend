import type {
  AlerteVersionDto,
  CoursDto,
  InsertionDto,
  NouvelleVersionDto,
  StructureCoursDto,
  StructurePositionsDto,
  VersionCoursDto,
} from '@/features/courses/infrastructure/CourseDto'
import { MAX_KEPT_VERSIONS } from '@/features/courses/domain/CourseVersion'
import type { PageDto, PlanPresentationDto } from '@/features/course-presentation/infrastructure/PresentationDto'
import type { QuestionResults } from '@/features/question-results/domain/QuestionResults'
import type { CourseQuizDto, NewInsertionDto, InsertionResponseDto } from '@/features/insertion/infrastructure/InsertionDto'
import type { BaremeUpdate, QuizBareme } from '@/features/quiz/domain/Bareme'
import type { ClassementDto } from '@/features/leaderboard/infrastructure/LeaderboardDto'
import type {
  NewQuizDto,
  QuestionDetailDto,
  QuestionDto,
  QuizDetailDto,
  QuizDuplicateDto,
  QuizResponseDto,
  QuizUpdateDto,
} from '@/features/quiz/infrastructure/QuizDto'
import { ApiError, NETWORK_STATUS, type ApiErrorDetail } from '@/shared/infrastructure/http/ApiError'
import {
  courseFixtures,
  DEMO_TEACHER,
  presentationFixtures,
  type MockCourse,
  type MockInsertion,
  type MockPresentation,
  type MockVersion,
} from './fixtures'
import { MAX_IMAGE_BYTES } from '@/features/quiz/domain/QuestionImage'
import { sniffImage } from './imageSignature'
import { mockLeaderboard } from './leaderboardSession'
import { orderPlanElements } from './orderPlanElements'
import { renderPageSvg } from './renderPageSvg'

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export interface MockServerOptions {
  /** Latence moyenne simulée (ms). */
  latencyMs?: number
  /** Persistance des présentations / session entre rechargements (localStorage par défaut). */
  storage?: KeyValueStorage | null
}

const STORAGE_KEYS = {
  session: 'quizmo.mock.session',
  presentations: 'quizmo.mock.presentations',
  courses: 'quizmo.mock.courses',
  questions: 'quizmo.mock.questions',
  leaderboardStart: 'quizmo.mock.classement.debut',
  quizzes: 'quizmo.mock.quizzes',
}

/** Contenu d'un quiz (CU1.7) ; l'insertion du cours (même id) garde son titre et son nombre de questions. */
interface MockQuizContent {
  id: string
  courseId: string
  titre: string
  dureeDefautSecondes: number
  questions: QuestionDetailDto[]
}

// Bornes de durée du back-end (app/quizzes/schemas.py), vérifiées à la modification (CU1.7).
const MIN_DURATION_SECONDS = 5
const MAX_DURATION_SECONDS = 300
const MAX_FILE_SIZE = 50 * 1024 * 1024

export interface ImportCourseInput {
  titre: string
  fichier: { name: string; type: string; size: number }
}

/**
 * Faux back-end en mémoire reproduisant API REST + CoursService + PdfService + PostgreSQL.
 * Renvoie des DTO et lève des `ApiError` (400, 401, 403, 404, 409, 413, 415, 422, 5xx, coupure réseau)
 * comme le ferait l'API. N'effectue AUCUN appel réseau.
 */
export class MockServer {
  private readonly latencyMs: number
  private readonly storage: KeyValueStorage | null
  private courses: MockCourse[]
  private presentations: MockPresentation[]
  /** Contenu des quiz créés ou modifiés ; ceux des données de démonstration sont générés à la première lecture. */
  private quizzes: Record<string, MockQuizContent>
  private sessionTeacherId: string | null
  /** Pages ayant déjà échoué une fois (scénario réseau instable). */
  private readonly failedOnce = new Set<string>()
  /** Barèmes des quiz en mémoire (QM-24). */
  private readonly baremes = new Map<string, QuizBareme>()
  /** QM-26 : propriétaire de chaque question créée (persisté), pour les contrôles 403 / 404. */
  private questionOwners: Record<string, string>
  /** QM-26 : images des questions, en mémoire seulement (URL `blob:`, perdues au rechargement). */
  private readonly questionImages = new Map<string, { idMedia: number; urlRelative: string }>()
  private nextMediaId = 1

  constructor(options: MockServerOptions = {}) {
    this.latencyMs = options.latencyMs ?? 400
    this.storage = options.storage === undefined ? (globalThis.localStorage ?? null) : options.storage
    this.courses = this.read(STORAGE_KEYS.courses) ?? structuredClone(courseFixtures)
    this.presentations = this.read(STORAGE_KEYS.presentations) ?? structuredClone(presentationFixtures)
    this.quizzes = this.read(STORAGE_KEYS.quizzes) ?? {}
    const session = this.read<{ teacherId: string | null }>(STORAGE_KEYS.session)
    this.sessionTeacherId = session ? session.teacherId : DEMO_TEACHER.id
    this.questionOwners = this.read(STORAGE_KEYS.questions) ?? {}
  }

  // ───────────────────────────── Auth (CU1.1, simplifié) ─────────────────────────────

  async me(): Promise<{ id: string; nom: string } | null> {
    await this.simulateNetwork()
    return this.sessionTeacherId === DEMO_TEACHER.id ? { id: DEMO_TEACHER.id, nom: DEMO_TEACHER.displayName } : null
  }

  async signIn(): Promise<{ id: string; nom: string }> {
    await this.simulateNetwork()
    this.sessionTeacherId = DEMO_TEACHER.id
    this.write(STORAGE_KEYS.session, { teacherId: this.sessionTeacherId })
    return { id: DEMO_TEACHER.id, nom: DEMO_TEACHER.displayName }
  }

  /** Simule l'expiration du JWT : les appels suivants renverront 401. */
  async expireSession(): Promise<void> {
    this.sessionTeacherId = null
    this.write(STORAGE_KEYS.session, { teacherId: null })
  }

  /** Remet les présentations, les cours et la session dans leur état initial. */
  reset(): void {
    this.courses = structuredClone(courseFixtures)
    this.presentations = structuredClone(presentationFixtures)
    this.quizzes = {}
    this.sessionTeacherId = DEMO_TEACHER.id
    this.failedOnce.clear()
    this.questionOwners = {}
    for (const image of this.questionImages.values()) URL.revokeObjectURL(image.urlRelative)
    this.questionImages.clear()
    this.storage?.removeItem(STORAGE_KEYS.questions)
    this.storage?.removeItem(STORAGE_KEYS.courses)
    this.storage?.removeItem(STORAGE_KEYS.quizzes)
    this.storage?.removeItem(STORAGE_KEYS.presentations)
    this.storage?.removeItem(STORAGE_KEYS.session)
    this.restartLeaderboard()
  }

  // ───────────────────────────── GET /cours ─────────────────────────────

  async listMyCourses(): Promise<CoursDto[]> {
    await this.simulateNetwork()
    const teacherId = this.requireSession()
    return this.courses.filter((course) => course.ownerId === teacherId).map((course) => this.toCoursDto(course))
  }

  // ───────────────────────────── GET /cours/{id} ─────────────────────────────

  async getCourse(courseId: string): Promise<CoursDto> {
    await this.simulateNetwork()
    const teacherId = this.requireSession()
    const course = this.courses.find((c) => c.id === courseId)
    if (!course) throw new ApiError(404, 'COURS_INTROUVABLE')
    if (course.ownerId !== teacherId) throw new ApiError(403, 'ACCES_REFUSE')
    return this.toCoursDto(course)
  }

  // ───────────────────────────── GET /cours/{id}/presentation ─────────────────────────────

  async openPresentation(courseId: string): Promise<PlanPresentationDto> {
    await this.simulateNetwork()
    const teacherId = this.requireSession()
    const course = this.courses.find((c) => c.id === courseId)
    if (!course) throw new ApiError(404, 'COURS_INTROUVABLE')
    if (course.ownerId !== teacherId) throw new ApiError(403, 'NON_PROPRIETAIRE')
    if (course.archive) throw new ApiError(409, 'COURS_ARCHIVE')
    const version = currentVersion(course)
    if (!course.pdfDisponible || !version || version.pages.length === 0) throw new ApiError(409, 'PDF_INDISPONIBLE')

    let presentation = this.presentations.find((p) => p.courseId === courseId)
    const resumed = Boolean(presentation)
    if (!presentation) {
      // Créer la présentation et figer la version courante.
      presentation = { id: `pres-${courseId}-${Date.now()}`, courseId, version: version.numero, position: 0 }
      this.presentations.push(presentation)
      this.persistPresentations()
    }
    const frozenNumber = presentation.version
    const frozen = course.versions.find((v) => v.numero === frozenNumber) ?? version

    return {
      id_presentation: presentation.id,
      cours: { id: course.id, titre: course.titre },
      version: { numero: frozen.numero, nb_pages: frozen.pages.length },
      elements: orderPlanElements(frozen.pages.length, course.insertions),
      position_courante: presentation.position,
      reprise: resumed,
    }
  }

  // ───────────────────────────── GET /cours/{id}/versions/{n}/pages/{p} ─────────────────────────────

  async getPage(courseId: string, versionNumber: number, pageNumber: number): Promise<PageDto> {
    await this.simulateNetwork()
    const teacherId = this.requireSession()
    const course = this.courses.find((c) => c.id === courseId)
    if (!course) throw new ApiError(404, 'COURS_INTROUVABLE')
    if (course.ownerId !== teacherId) throw new ApiError(403, 'NON_PROPRIETAIRE')
    const version = course.versions.find((v) => v.numero === versionNumber)
    const page = version?.pages[pageNumber - 1]
    if (!version || !page) throw new ApiError(404, 'PAGE_INTROUVABLE')

    const failureKey = `${courseId}:${pageNumber}`
    if (course.pagesEnEchecUneFois?.includes(pageNumber) && !this.failedOnce.has(failureKey)) {
      this.failedOnce.add(failureKey)
      throw new ApiError(NETWORK_STATUS, 'RESEAU', 'Coupure réseau simulée')
    }

    return {
      numero_page: pageNumber,
      type_media: 'image/svg+xml',
      url: renderPageSvg({
        courseTitle: course.titre,
        pageTitle: page.titre,
        points: page.points,
        pageNumber,
        pageCount: version.pages.length,
        version: version.numero,
        accent: course.accent,
      }),
    }
  }

  // ───────────────────────────── PUT /presentations/{id}/position (hypothèse) ─────────────────────────────

  async savePosition(presentationId: string, position: number): Promise<void> {
    await this.simulateNetwork(0.3)
    this.requireSession()
    const presentation = this.presentations.find((p) => p.id === presentationId)
    if (!presentation) throw new ApiError(404, 'PRESENTATION_INTROUVABLE')
    presentation.position = position
    this.persistPresentations()
  }

  // ───────────────────────────── POST /presentations/{id}/cloture (hypothèse) ─────────────────────────────

  async closePresentation(presentationId: string): Promise<void> {
    await this.simulateNetwork(0.5)
    this.requireSession()
    // Idempotent : clôturer une présentation déjà clôturée n'est pas une erreur.
    this.presentations = this.presentations.filter((p) => p.id !== presentationId)
    this.persistPresentations()
  }

  // ───────────────────────────── QM-21 : GET /api/sessions/{id}/questions/{id}/resultats ─────────────────────────────

  async getQuestionResults(sessionId: string, questionId: string): Promise<QuestionResults> {
    await this.simulateNetwork()
    this.requireSession()
    if (sessionId === 'inconnu' || questionId === 'inconnu') throw new ApiError(404, 'RESSOURCE_INTROUVABLE')
    if (questionId === 'en-cours') throw new ApiError(409, 'QUESTION_NON_CLOSE')

    if (questionId === 'vide') {
      return {
        questionId,
        type: 'QCM',
        statement: 'Quelle est la complexité d’une recherche dichotomique ?',
        participantCount: 4,
        responseCount: 0,
        successRate: 0,
        averageTimeSeconds: null,
        optionDistribution: [
          { optionId: 'a', label: 'O(log n)', count: 0, percentage: 0, correct: true },
          { optionId: 'b', label: 'O(n)', count: 0, percentage: 0, correct: false },
        ],
        pairDistribution: null,
        openDistribution: null,
      }
    }

    if (questionId === 'relier') {
      return {
        questionId,
        type: 'RELIER',
        statement: 'Reliez chaque algorithme à sa complexité moyenne',
        participantCount: 10,
        responseCount: 10,
        successRate: 70,
        averageTimeSeconds: 11.2,
        optionDistribution: null,
        pairDistribution: [
          { left: 'Tri fusion', right: 'O(n log n)', percentage: 90 },
          { left: 'Recherche linéaire', right: 'O(n)', percentage: 80 },
          { left: 'Accès tableau', right: 'O(1)', percentage: 100 },
        ],
        openDistribution: null,
      }
    }

    if (questionId === 'libre') {
      return {
        questionId,
        type: 'LIBRE',
        statement: 'Quelle est la complexité du tri rapide dans le pire cas ?',
        participantCount: 20,
        responseCount: 18,
        successRate: 55,
        averageTimeSeconds: 9.5,
        optionDistribution: null,
        pairDistribution: null,
        openDistribution: [
          { answer: 'O(n²)', count: 11, percentage: 61, correct: true },
          { answer: 'O(n log n)', count: 5, percentage: 28, correct: false },
          { answer: 'Autres', count: 2, percentage: 11, correct: null },
        ],
      }
    }

    if (questionId === 'sondage') {
      return {
        questionId,
        type: 'QCM',
        statement: 'Avez-vous trouvé ce chapitre clair ?',
        participantCount: 25,
        responseCount: 25,
        successRate: null,
        averageTimeSeconds: null,
        optionDistribution: [
          { optionId: 'a', label: 'Oui, très clair', count: 17, percentage: 68, correct: null },
          { optionId: 'b', label: 'À revoir', count: 6, percentage: 24, correct: null },
          { optionId: 'c', label: 'Pas encore', count: 2, percentage: 8, correct: null },
        ],
        pairDistribution: null,
        openDistribution: null,
      }
    }

    return {
      questionId,
      type: 'QCM',
      statement: 'Quelle est la complexité du tri fusion ?',
      participantCount: 4,
      responseCount: 3,
      successRate: 50,
      averageTimeSeconds: 8.4,
      optionDistribution: [
        { optionId: 'a', label: 'O(n log n)', count: 2, percentage: 67, correct: true },
        { optionId: 'b', label: 'O(n²)', count: 1, percentage: 33, correct: false },
        { optionId: 'c', label: 'O(1)', count: 0, percentage: 0, correct: false },
      ],
      pairDistribution: null,
      openDistribution: null,
    }
  }

  // ───────────────────────────── POST /cours (CU1.2) ─────────────────────────────

  async importCourse(input: ImportCourseInput): Promise<CoursDto> {
    await this.simulateNetwork()
    const teacherId = this.requireSession()

    if (input.titre.trim().length === 0) throw new ApiError(400, 'TITRE_MANQUANT')
    const estPdf = input.fichier.type === 'application/pdf' || input.fichier.name.toLowerCase().endsWith('.pdf')
    if (!estPdf) throw new ApiError(415, 'FORMAT_NON_PDF')
    if (input.fichier.size > MAX_FILE_SIZE) throw new ApiError(413, 'FICHIER_TROP_VOLUMINEUX')
    // Scénarios de démonstration déclenchés par le titre, le temps que la lecture réelle du PDF soit branchée.
    if (input.titre.trim().toLowerCase() === 'illisible') throw new ApiError(422, 'PDF_ILLISIBLE')
    if (input.titre.trim().toLowerCase() === 'erreur') throw new ApiError(503, 'BDD_INDISPONIBLE')

    const pageCount = Math.max(1, Math.round(input.fichier.size / (80 * 1024)))
    const course: MockCourse = {
      id: `c-${slugify(input.titre)}-${Date.now().toString(36)}`,
      ownerId: teacherId,
      titre: input.titre.trim(),
      description: '',
      archive: false,
      pdfDisponible: true,
      dateMaj: new Date().toISOString(),
      accent: '#6c2bd9',
      versions: [
        {
          numero: 1,
          estCourante: true,
          pages: Array.from({ length: pageCount }, () => ({ titre: '', points: [] })),
        },
      ],
      insertions: [],
    }
    this.courses.push(course)
    this.persistCourses()
    return this.toCoursDto(course)
  }

  // ───────────────────────────── POST /cours/{idCours}/quiz (CU1.3/CU1.4) ─────────────────────────────

  async createQuiz(courseId: string, input: NewQuizDto): Promise<QuizResponseDto> {
    await this.simulateNetwork()
    const teacherId = this.requireSession()
    const course = this.courses.find((c) => c.id === courseId)
    if (!course) throw new ApiError(404, 'COURS_INTROUVABLE')
    if (course.ownerId !== teacherId) throw new ApiError(403, 'ACCES_REFUSE')

    const pageCount = currentVersion(course)?.pages.length ?? 0
    if (input.titre.trim().length === 0) throw new ApiError(400, 'CHAMP_OBLIGATOIRE')
    if (!Number.isInteger(input.apresPage) || input.apresPage < 0 || input.apresPage > pageCount) {
      throw new ApiError(400, 'POSITION_INVALIDE')
    }
    if (input.questions.length === 0) throw new ApiError(400, 'QUIZ_SANS_QUESTION')
    for (const question of input.questions) {
      const code = questionDtoError(question)
      if (code) throw new ApiError(400, code)
    }

    const ordre = course.insertions.filter((insertion) => insertion.apresPage === input.apresPage).length + 1
    const quizId = `q-${slugify(input.titre)}-${Date.now().toString(36)}`
    course.insertions.push({
      id: quizId,
      type: 'QUIZ',
      apresPage: input.apresPage,
      ordre,
      titre: input.titre.trim(),
      nbQuestions: input.questions.length,
    })
    // Chaque question reçoit un identifiant : c'est à lui que s'attache une image (QM-26).
    const questions = input.questions.map((question, index) => ({ ...question, idQuestion: `${quizId}-q${index + 1}` }))
    this.quizzes[quizId] = {
      id: quizId,
      courseId: course.id,
      titre: input.titre.trim(),
      dureeDefautSecondes: input.dureeDefautSecondes,
      questions,
    }
    this.persistCourses()
    this.baremes.set(quizId, {
      quizId,
      courseId: course.id,
      quizTitle: input.titre.trim(),
      type: 'NOTE',
      bonusActive: true,
      pointsMax: input.questions.length * 1000,
      questions: input.questions.map((q, index) => ({
        questionId: questions[index].idQuestion,
        statement: q.enonce,
        typeLabel: q.type === 'QCM' ? 'QCM' : 'Réponse libre',
        hasCorrectAnswer:
          q.type === 'QCM'
            ? (q.configuration as { options: { correct: boolean }[] }).options.some((o) => o.correct)
            : (q.configuration as { reponsesAcceptees: string[] }).reponsesAcceptees.length > 0,
        points: 1000,
      })),
    })
    this.persistQuizzes()

    for (const question of questions) this.questionOwners[question.idQuestion] = teacherId
    this.write(STORAGE_KEYS.questions, this.questionOwners)

    return { id: quizId, idCours: course.id, titre: input.titre.trim(), apresPage: input.apresPage, questions }
  }

  // ───────────────────────── POST / DELETE /questions/{id}/image (QM-26) ─────────────────────────

  /**
   * Mêmes contrôles et même ordre que le back-end : 401, 404, 403, puis 413 et 415 (signature réelle).
   * Un nom de fichier contenant « panne » simule une panne d'écriture (503, RIMG-15).
   */
  async attachQuestionImage(questionId: string, file: File): Promise<{ idMedia: number; urlRelative: string }> {
    await this.simulateNetwork(2)
    this.ownedQuestion(questionId)
    if (file.size > MAX_IMAGE_BYTES) throw new ApiError(413, 'FICHIER_TROP_VOLUMINEUX')
    const bytes = new Uint8Array(await file.arrayBuffer())
    const sniff = sniffImage(bytes)
    if (!sniff.ok) throw new ApiError(415, sniff.reason === 'FORMAT' ? 'FORMAT_IMAGE_REFUSE' : 'IMAGE_ILLISIBLE')
    if (file.name.toLowerCase().includes('panne')) throw new ApiError(503, 'BDD_INDISPONIBLE')

    const previous = this.questionImages.get(questionId)
    if (previous) URL.revokeObjectURL(previous.urlRelative)
    const image = { idMedia: this.nextMediaId++, urlRelative: URL.createObjectURL(new Blob([bytes], { type: sniff.mimeType })) }
    this.questionImages.set(questionId, image)
    return image
  }

  async removeQuestionImage(questionId: string): Promise<void> {
    await this.simulateNetwork()
    this.ownedQuestion(questionId)
    const previous = this.questionImages.get(questionId)
    if (previous) URL.revokeObjectURL(previous.urlRelative)
    this.questionImages.delete(questionId)
  }

  private ownedQuestion(questionId: string): void {
    const teacherId = this.requireSession()
    const owner = this.questionOwners[questionId]
    if (!owner) throw new ApiError(404, 'QUESTION_INTROUVABLE')
    if (owner !== teacherId) throw new ApiError(403, 'ACCES_REFUSE')
  }

  // ───────────────────────────── QM-24 : GET / PUT /api/quiz/{id}/bareme ─────────────────────────────

  private resolveQuizBareme(quizId: string): { course: MockCourse; bareme: QuizBareme } {
    for (const course of this.courses) {
      const insertion = course.insertions.find((i) => i.type === 'QUIZ' && i.id === quizId)
      if (!insertion) continue
      this.ownedCourse(course.id)
      const existing = this.baremes.get(quizId)
      if (existing) return { course, bareme: existing }

      const count = Math.max(1, insertion.nbQuestions ?? 3)
      const questions = Array.from({ length: count }, (_, idx) => ({
        questionId: `${quizId}-q${idx + 1}`, // même numérotation que les questions du quiz (CU1.7)
        statement: `Question ${idx + 1} de « ${insertion.titre} »`,
        typeLabel: idx === 1 ? 'QCM multiple' : 'QCM',
        hasCorrectAnswer: true,
        points: 1000,
      }))
      const created: QuizBareme = {
        quizId,
        courseId: course.id,
        quizTitle: insertion.titre,
        type: 'NOTE',
        bonusActive: true,
        pointsMax: count * 1000,
        questions,
      }
      this.baremes.set(quizId, created)
      return { course, bareme: created }
    }
    throw new ApiError(404, 'RESSOURCE_INTROUVABLE')
  }

  async getBareme(quizId: string): Promise<QuizBareme> {
    await this.simulateNetwork()
    return structuredClone(this.resolveQuizBareme(quizId).bareme)
  }

  async updateBareme(quizId: string, update: BaremeUpdate): Promise<QuizBareme> {
    await this.simulateNetwork()
    const { course, bareme } = this.resolveQuizBareme(quizId)
    if (this.isInSession(course.id)) throw new ApiError(409, 'QUIZ_EN_SEANCE')
    if (update.type !== 'NOTE' && update.type !== 'SONDAGE') throw new ApiError(400, 'VALIDATION')

    const pointsById = new Map(update.questions.map((q) => [q.questionId, q.points]))
    for (const q of update.questions) {
      if (!bareme.questions.some((known) => known.questionId === q.questionId)) {
        throw new ApiError(400, 'VALIDATION')
      }
      if (!Number.isInteger(q.points) || q.points < 0 || q.points > 2000) {
        throw new ApiError(400, 'VALIDATION')
      }
    }

    if (update.type === 'NOTE' && bareme.questions.some((q) => !q.hasCorrectAnswer)) {
      throw new ApiError(422, 'QUESTIONS_SANS_BONNE_REPONSE')
    }

    // RB-06 : en mode Sondage, les points et le bonus sont conservés en base même si masqués à l'écran.
    const nextQuestions = bareme.questions.map((q) => ({
      ...q,
      points: update.type === 'NOTE' ? (pointsById.get(q.questionId) ?? q.points) : q.points,
    }))
    const updated: QuizBareme = {
      ...bareme,
      type: update.type,
      bonusActive: update.type === 'NOTE' ? update.bonusActive : bareme.bonusActive,
      pointsMax: nextQuestions.reduce((sum, q) => sum + q.points, 0),
      questions: nextQuestions,
    }
    this.baremes.set(quizId, updated)
    return structuredClone(updated)
  }

  // ───────────────────────────── GET /cours/{id}/quiz (choix du quiz existant à insérer) ─────────────────────────────

  async listCourseQuizzes(courseId: string): Promise<CourseQuizDto[]> {
    await this.simulateNetwork()
    const teacherId = this.requireSession()
    const course = this.courses.find((c) => c.id === courseId)
    if (!course) throw new ApiError(404, 'COURS_INTROUVABLE')
    if (course.ownerId !== teacherId) throw new ApiError(403, 'ACCES_REFUSE')
    return this.courseQuizzes(course)
  }

  /**
   * Quiz du cours : ceux placés dans la version courante (`apresPage`), ceux que seule une version
   * précédente porte, et ceux créés ou modifiés ici (`quizzes`), qui survivent à la purge d'une version.
   */
  private courseQuizzes(course: MockCourse): CourseQuizDto[] {
    const known = new Map<string, CourseQuizDto>()
    const remember = (insertion: MockInsertion, apresPage: number | null) => {
      if (insertion.type !== 'QUIZ' || known.has(insertion.id)) return
      known.set(insertion.id, { idQuiz: insertion.id, titre: insertion.titre, nbQuestions: insertion.nbQuestions ?? 1, apresPage })
    }
    course.insertions.forEach((insertion) => remember(insertion, insertion.apresPage))
    course.versions.forEach((version) => version.insertions?.forEach((insertion) => remember(insertion, null)))
    for (const content of Object.values(this.quizzes)) {
      if (content.courseId !== course.id) continue
      known.set(content.id, {
        idQuiz: content.id,
        titre: content.titre,
        nbQuestions: content.questions.length,
        apresPage: known.get(content.id)?.apresPage ?? null,
      })
    }
    return [...known.values()]
  }

  // ───────────────────────────── POST /cours/{id}/versions/{n}/insertions (CU1.4) ─────────────────────────────

  async insertQuiz(courseId: string, input: NewInsertionDto): Promise<InsertionResponseDto> {
    await this.simulateNetwork()
    const teacherId = this.requireSession()
    const course = this.courses.find((c) => c.id === courseId)
    if (!course) throw new ApiError(404, 'RESSOURCE_INTROUVABLE')
    if (course.ownerId !== teacherId) throw new ApiError(403, 'ACCES_REFUSE')

    const pageCount = currentVersion(course)?.pages.length ?? 0
    if (!Number.isInteger(input.apresPage) || input.apresPage < 0 || input.apresPage > pageCount) {
      throw new ApiError(400, 'PAGE_INVALIDE')
    }
    // Scénario de démonstration par identifiant (le choix se fait dans la liste des quiz du cours).
    if (input.idQuiz === 'version-archivee') throw new ApiError(409, 'VERSION_NON_COURANTE')
    // Comme le back-end : un quiz d'un autre cours, inconnu ou sans question est refusé.
    const quiz = this.courseQuizzes(course).find((q) => q.idQuiz === input.idQuiz)
    if (!quiz || quiz.nbQuestions < 1) throw new ApiError(422, 'QUIZ_INVALIDE')
    if (quiz.apresPage !== null) throw new ApiError(409, 'QUIZ_DEJA_INSERE')

    const ordre = course.insertions.filter((insertion) => insertion.apresPage === input.apresPage).length + 1
    course.insertions.push({ id: quiz.idQuiz, type: 'QUIZ', apresPage: input.apresPage, ordre, titre: quiz.titre, nbQuestions: quiz.nbQuestions })
    this.persistCourses()

    return { idInsertion: `ins-${Date.now().toString(36)}`, apresPage: input.apresPage, ordre }
  }

  // ───────────────────────────── CU1.7 : GET /quiz/{id} ─────────────────────────────

  async getQuiz(quizId: string): Promise<QuizDetailDto> {
    await this.simulateNetwork()
    const { course, content } = this.ownedQuiz(quizId)
    this.trackQuestions(course, content)
    return this.toQuizDetailDto(course, content)
  }

  // ───────────────────────────── CU1.7 : PUT /quiz/{id} ─────────────────────────────

  async updateQuiz(quizId: string, input: QuizUpdateDto): Promise<QuizDetailDto> {
    await this.simulateNetwork()
    const { course, content } = this.ownedQuiz(quizId)
    if (this.isInSession(course.id)) throw new ApiError(409, 'COURS_VERROUILLE')

    const details = quizUpdateDetails(input, new Set(content.questions.map((q) => q.idQuestion)))
    if (details.length > 0) throw new ApiError(400, 'VALIDATION', 'Le quiz contient des erreurs', details)

    const stamp = Date.now().toString(36)
    const updated: MockQuizContent = {
      ...content,
      titre: input.titre.trim(),
      dureeDefautSecondes: input.dureeDefautSecondes,
      questions: input.questions.map((question, index) => ({
        ...question,
        idQuestion: question.idQuestion ?? `${quizId}-n${stamp}-${index + 1}`,
      })),
    }
    this.quizzes[quizId] = updated
    // Comme le back-end : une question conservée garde son identifiant, donc son image ; une question
    // supprimée perd la sienne (ON DELETE CASCADE sur question_medias).
    const keptIds = new Set(updated.questions.map((q) => q.idQuestion))
    this.forgetQuestions(content.questions.map((q) => q.idQuestion).filter((id) => !keptIds.has(id)))
    this.trackQuestions(course, updated)
    course.insertions = course.insertions.map((i) =>
      i.id === quizId ? { ...i, titre: updated.titre, nbQuestions: updated.questions.length } : i,
    )
    course.dateMaj = new Date().toISOString()
    this.persistCourses()
    this.persistQuizzes()
    return this.toQuizDetailDto(course, updated)
  }

  // ───────────────────────────── CU1.7 : DELETE /quiz/{id} ─────────────────────────────

  async deleteQuiz(quizId: string): Promise<void> {
    await this.simulateNetwork()
    const { course, content } = this.ownedQuiz(quizId)
    if (this.isInSession(course.id)) throw new ApiError(409, 'COURS_VERROUILLE')
    // Cascade : questions (contenu, images) et insertion du quiz dans le cours.
    this.forgetQuestions(content.questions.map((q) => q.idQuestion))
    course.insertions = course.insertions.filter((i) => i.id !== quizId)
    // Comme les clés étrangères du back-end : le quiz quitte aussi les versions précédentes.
    for (const version of course.versions) {
      if (version.insertions) version.insertions = version.insertions.filter((i) => i.id !== quizId)
    }
    delete this.quizzes[quizId]
    course.dateMaj = new Date().toISOString()
    this.persistCourses()
    this.persistQuizzes()
  }

  // ───────────────────────────── DELETE /cours/{id}/insertions/{idInsertion} ─────────────────────────────

  /** Retire un quiz du déroulé sans le supprimer : son contenu est gardé, il pourra être réinséré. */
  async removeInsertion(courseId: string, insertionId: string): Promise<void> {
    await this.simulateNetwork()
    const course = this.ownedCourse(courseId)
    if (this.isInSession(course.id)) throw new ApiError(409, 'COURS_VERROUILLE')
    const removed = course.insertions.find((i) => i.id === insertionId)
    if (!removed) throw new ApiError(404, 'RESSOURCE_INTROUVABLE')
    if (removed.type === 'QUIZ') {
      // Le quiz reste dans le cours (GET /cours/{id}/quiz le donne sans page) : on fige son contenu.
      this.quizzes[removed.id] = this.ownedQuiz(removed.id).content
      this.persistQuizzes()
    }
    course.insertions = course.insertions
      .filter((i) => i.id !== insertionId)
      .map((i) => (i.apresPage === removed.apresPage && i.ordre > removed.ordre ? { ...i, ordre: i.ordre - 1 } : i))
    course.dateMaj = new Date().toISOString()
    this.persistCourses()
  }

  // ───────────────────────────── QM-30 : POST /quiz/{id}/dupliquer ─────────────────────────────

  async duplicateQuiz(quizId: string, input: QuizDuplicateDto): Promise<QuizDetailDto> {
    await this.simulateNetwork()
    const { course: source, content } = this.ownedQuiz(quizId)
    const target = input.idCoursCible === undefined ? source : this.courses.find((c) => c.id === input.idCoursCible)
    if (!target) throw new ApiError(404, 'COURS_INTROUVABLE')
    if (target.ownerId !== this.requireSession()) throw new ApiError(403, 'ACCES_REFUSE')
    if (this.isInSession(target.id)) throw new ApiError(409, 'COURS_VERROUILLE')

    const pageCount = currentVersion(target)?.pages.length ?? 0
    const page = input.positionApresPage
    if (page !== undefined && (!Number.isInteger(page) || page < 1 || page > pageCount)) {
      throw new ApiError(400, 'VALIDATION', 'La requête contient des erreurs', [
        { champ: 'positionApresPage', code: 'POSITION_INVALIDE' },
      ])
    }

    // Nouveaux identifiants ; ni séance ni résultat (le mock n'en garde pas par quiz).
    const copyId = `${quizId}-copie-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    const copy: MockQuizContent = {
      id: copyId,
      courseId: target.id,
      titre: `${content.titre} (Copie)`,
      dureeDefautSecondes: content.dureeDefautSecondes,
      questions: content.questions.map((question, index) => ({ ...structuredClone(question), idQuestion: `${copyId}-q${index + 1}` })),
    }
    const entry = { id: copyId, type: 'QUIZ' as const, titre: copy.titre, nbQuestions: copy.questions.length }
    const original = source.insertions.find((i) => i.id === quizId)!
    if (page === undefined && target === source) {
      // A1 : juste après le quiz d'origine, avant ce qui le suivait sur la même page.
      target.insertions = [
        ...target.insertions.map((i) =>
          i.apresPage === original.apresPage && i.ordre > original.ordre ? { ...i, ordre: i.ordre + 1 } : i,
        ),
        { ...entry, apresPage: original.apresPage, ordre: original.ordre + 1 },
      ]
    } else {
      // A2 : après la page choisie, sinon en fin de support.
      const apresPage = page ?? pageCount
      const ordre = target.insertions.filter((i) => i.apresPage === apresPage).length + 1
      target.insertions.push({ ...entry, apresPage, ordre })
    }
    this.quizzes[copyId] = copy
    this.trackQuestions(target, copy)
    target.dateMaj = new Date().toISOString()
    this.persistCourses()
    this.persistQuizzes()
    return this.toQuizDetailDto(target, copy)
  }

  // ───────────────────────────── QM-17 : GET /api/v1/courses/{id}/structure ─────────────────────────────

  async getStructure(courseId: string): Promise<StructureCoursDto> {
    await this.simulateNetwork()
    return this.toStructureDto(this.ownedCourse(courseId))
  }

  // ───────────────────────────── QM-17 : PUT /api/v1/courses/{id}/structure ─────────────────────────────

  async saveStructure(courseId: string, body: StructurePositionsDto): Promise<void> {
    await this.simulateNetwork()
    const course = this.ownedCourse(courseId)
    this.assertEditable(course)
    const pageCount = currentVersion(course)?.pages.length ?? 0
    const byId = new Map(body.positions.map((p) => [p.id, p]))
    const valid =
      body.positions.length === course.insertions.length &&
      course.insertions.every((i) => byId.has(i.id)) &&
      body.positions.every((p) => Number.isInteger(p.after_page) && p.after_page >= 0 && p.after_page <= pageCount)
    if (!valid) throw new ApiError(422, 'POSITION_INVALIDE')

    course.insertions = course.insertions.map((i) => {
      const position = byId.get(i.id)!
      return { ...i, apresPage: position.after_page, ordre: position.ordre }
    })
    course.dateMaj = new Date().toISOString()
    this.persistCourses()
  }

  // ───────────────────────────── QM-16 : POST /api/cours/{id}/versions ─────────────────────────────

  async updateVersion(
    courseId: string,
    fichier: { name: string; type: string; size: number },
  ): Promise<NouvelleVersionDto> {
    await this.simulateNetwork()
    const course = this.ownedCourse(courseId)
    this.assertEditable(course)

    const estPdf = fichier.type === 'application/pdf' || fichier.name.toLowerCase().endsWith('.pdf')
    if (!estPdf) throw new ApiError(415, 'FORMAT_NON_PDF')
    if (fichier.size === 0) throw new ApiError(400, 'FICHIER_MANQUANT')
    if (fichier.size > MAX_FILE_SIZE) throw new ApiError(413, 'FICHIER_TROP_VOLUMINEUX')
    if (fichier.name.toLowerCase().includes('illisible')) throw new ApiError(422, 'PDF_ILLISIBLE')
    if (fichier.name.toLowerCase().includes('erreur')) throw new ApiError(503, 'BDD_INDISPONIBLE')

    const pageCount = Math.max(1, Math.round(fichier.size / (80 * 1024)))
    const nextNumber = Math.max(0, ...course.versions.map((v) => v.numero)) + 1
    const snapshot = structuredClone(course.insertions)
    course.versions = [
      ...course.versions.map((v) =>
        v.estCourante ? { ...v, estCourante: false, insertions: snapshot } : { ...v, estCourante: false },
      ),
      {
        id: `${course.id}-v${nextNumber}`,
        numero: nextNumber,
        estCourante: true,
        origine: 'IMPORT',
        idVersionSource: null,
        dateCreation: new Date().toISOString(),
        pages: Array.from({ length: pageCount }, () => ({ titre: '', points: [] })),
      },
    ]

    const alertes: AlerteVersionDto[] = []
    course.insertions = course.insertions.map((insertion) => {
      if (insertion.apresPage <= pageCount) return insertion
      alertes.push({
        id_insertion: insertion.id,
        type: insertion.type,
        titre: insertion.titre,
        apres_page_avant: insertion.apresPage,
        apres_page: pageCount,
      })
      return { ...insertion, apresPage: pageCount }
    })
    course.dateMaj = new Date().toISOString()
    this.persistCourses()

    return {
      ...this.toStructureDto(course),
      alertes,
    }
  }

  // ───────────────────────────── QM-29 : GET /api/cours/{id}/versions ─────────────────────────────

  async listVersions(courseId: string): Promise<VersionCoursDto[]> {
    await this.simulateNetwork()
    const course = this.ownedCourse(courseId)
    return course.versions.map((v) => {
      const insertions = v.estCourante ? course.insertions : (v.insertions ?? [])
      return {
        id: versionIdOf(course, v),
        numero: v.numero,
        nb_pages: v.pages.length,
        est_courante: v.estCourante,
        origine: v.origine ?? 'IMPORT',
        id_version_source: v.idVersionSource ?? null,
        nb_quiz: insertions.filter((i) => i.type === 'QUIZ').length,
        date_creation: v.dateCreation,
      }
    })
  }

  // ───────────────────────────── QM-29 : POST /api/cours/{id}/versions/{idVersion}/restore ─────────────────────────────

  async restoreVersion(courseId: string, versionId: string): Promise<StructureCoursDto> {
    await this.simulateNetwork()
    const teacherId = this.requireSession()
    const course = this.courses.find((c) => c.id === courseId)
    if (!course) throw new ApiError(404, 'COURS_INTROUVABLE')
    if (course.ownerId !== teacherId) throw new ApiError(403, 'ACCES_REFUSE')
    this.assertEditable(course)
    if (!versionId || versionId.trim().length === 0 || versionId === 'invalide') {
      throw new ApiError(400, 'VALIDATION')
    }
    // Scénario de test RR-11 (panne base pendant la transaction) : échec avant toute écriture (rollback).
    if (versionId === 'panne') throw new ApiError(503, 'BDD_INDISPONIBLE')

    const source = course.versions.find((v) => versionIdOf(course, v) === versionId)
    if (!source) throw new ApiError(404, 'VERSION_INTROUVABLE')
    if (source.estCourante) throw new ApiError(409, 'VERSION_DEJA_COURANTE')

    const activeSnapshot = structuredClone(course.insertions)
    const sourceInsertions = structuredClone(source.insertions ?? [])
    const sourcePages = structuredClone(source.pages)
    const nextNumber = Math.max(0, ...course.versions.map((v) => v.numero)) + 1
    const sourceId = versionIdOf(course, source)

    const restoredVersion: MockVersion = {
      id: `${course.id}-v${nextNumber}`,
      numero: nextNumber,
      estCourante: true,
      origine: 'RESTAURATION',
      idVersionSource: sourceId,
      dateCreation: new Date().toISOString(),
      pages: sourcePages,
      insertions: structuredClone(sourceInsertions),
    }

    course.versions = [
      ...course.versions.map((v) =>
        v.estCourante ? { ...v, estCourante: false, insertions: activeSnapshot } : { ...v, estCourante: false },
      ),
      restoredVersion,
    ]

    if (course.versions.length > MAX_KEPT_VERSIONS) {
      const oldest = course.versions.reduce((min, v) => (v.numero < min.numero ? v : min))
      const oldestId = versionIdOf(course, oldest)
      course.versions = course.versions
        .filter((v) => v.numero !== oldest.numero)
        .map((v) => (v.idVersionSource === oldestId ? { ...v, idVersionSource: null } : v))
    }

    course.insertions = sourceInsertions
    course.dateMaj = new Date().toISOString()
    this.persistCourses()

    return this.toStructureDto(course)
  }

  // ───────────────────────────── QM-17 : DELETE /api/v1/courses/{id} ─────────────────────────────

  async deleteCourse(courseId: string): Promise<void> {
    await this.simulateNetwork()
    const course = this.ownedCourse(courseId)
    if (this.isInSession(course.id)) throw new ApiError(409, 'COURS_VERROUILLE')
    // Purge RGPD : cours, versions, fichiers PDF, insertions et présentations / résultats associés.
    this.courses = this.courses.filter((c) => c.id !== courseId)
    this.presentations = this.presentations.filter((p) => p.courseId !== courseId)
    this.persistCourses()
    this.persistPresentations()
  }

  // ─────────────────────── GET /sessions/{id}/classement (CU3.4) ───────────────────────

  /**
   * Classement d'une séance simulée (`leaderboardSession.ts`). Les questions se ferment au fil
   * du temps depuis la première consultation, horloge conservée dans `localStorage`.
   */
  async getLeaderboard(sessionId: string, participantToken: string): Promise<ClassementDto> {
    await this.simulateNetwork()
    let startedAt = this.read<number>(STORAGE_KEYS.leaderboardStart)
    if (startedAt === null) {
      startedAt = Date.now()
      this.write(STORAGE_KEYS.leaderboardStart, startedAt)
    }
    return mockLeaderboard(sessionId, participantToken, Date.now() - startedAt)
  }

  /** Rejoue la séance simulée depuis le début (attente avant la question 1). */
  restartLeaderboard(): void {
    this.storage?.removeItem(STORAGE_KEYS.leaderboardStart)
  }

  // ───────────────────────────── Interne ─────────────────────────────

  private toCoursDto(course: MockCourse): CoursDto {
    const version = currentVersion(course)
    return {
      id: course.id,
      titre: course.titre,
      description: course.description,
      version_courante: version?.numero ?? 0,
      nb_pages: version?.pages.length ?? 0,
      nb_quiz: course.insertions.filter((i) => i.type === 'QUIZ').length,
      nb_leaderboards: course.insertions.filter((i) => i.type === 'LEADERBOARD').length,
      archive: course.archive,
      pdf_disponible: course.pdfDisponible,
      presentation_active: this.presentations.some((p) => p.courseId === course.id),
      date_maj: course.dateMaj,
    }
  }

  private ownedCourse(courseId: string): MockCourse {
    const teacherId = this.requireSession()
    const course = this.courses.find((c) => c.id === courseId)
    if (!course) throw new ApiError(404, 'COURS_INTROUVABLE')
    if (course.ownerId !== teacherId) throw new ApiError(403, 'NON_PROPRIETAIRE')
    return course
  }

  /** Quiz existant (404), d'un cours de l'enseignant connecté (403), avec son contenu. */
  private ownedQuiz(quizId: string): { course: MockCourse; content: MockQuizContent } {
    const teacherId = this.requireSession()
    const stored = this.quizzes[quizId]
    const course =
      (stored ? this.courses.find((c) => c.id === stored.courseId) : undefined) ??
      this.courses.find(
        (c) =>
          c.insertions.some((i) => i.id === quizId && i.type === 'QUIZ') ||
          c.versions.some((v) => v.insertions?.some((i) => i.id === quizId && i.type === 'QUIZ')),
      )
    if (!course) throw new ApiError(404, 'QUIZ_INTROUVABLE')
    if (course.ownerId !== teacherId) throw new ApiError(403, 'ACCES_REFUSE')
    const insertion =
      course.insertions.find((i) => i.id === quizId) ??
      course.versions.reduce<MockInsertion | undefined>(
        (found, v) => found ?? v.insertions?.find((i) => i.id === quizId),
        undefined,
      )
    const content =
      stored ??
      demoQuizContent(course.id, quizId, insertion?.titre ?? 'Quiz', insertion?.nbQuestions ?? 1)
    return { course, content }
  }

  private toQuizDetailDto(course: MockCourse, content: MockQuizContent): QuizDetailDto {
    return {
      id: content.id,
      idCours: course.id,
      titre: content.titre,
      dureeDefautSecondes: content.dureeDefautSecondes,
      apresPage: course.insertions.find((i) => i.id === content.id)?.apresPage ?? null,
      // QM-26 : l'image de chaque question, comme `image` dans la réponse du back-end.
      questions: content.questions.map((question) => ({
        ...structuredClone(question),
        image: this.questionImages.get(question.idQuestion) ?? null,
      })),
    }
  }

  /**
   * QM-26 : rend les questions d'un quiz relu, modifié ou copié illustrables (`attachQuestionImage`
   * vérifie leur propriétaire), y compris les questions générées des quiz de démonstration.
   */
  private trackQuestions(course: MockCourse, content: MockQuizContent): void {
    const missing = content.questions.filter((q) => this.questionOwners[q.idQuestion] !== course.ownerId)
    if (missing.length === 0) return
    for (const question of missing) this.questionOwners[question.idQuestion] = course.ownerId
    this.write(STORAGE_KEYS.questions, this.questionOwners)
  }

  /** Questions supprimées : plus de propriétaire ni d'image. */
  private forgetQuestions(questionIds: string[]): void {
    if (questionIds.length === 0) return
    for (const id of questionIds) {
      delete this.questionOwners[id]
      const image = this.questionImages.get(id)
      if (image) URL.revokeObjectURL(image.urlRelative)
      this.questionImages.delete(id)
    }
    this.write(STORAGE_KEYS.questions, this.questionOwners)
  }

  private persistQuizzes(): void {
    this.write(STORAGE_KEYS.quizzes, this.quizzes)
  }

  private isInSession(courseId: string): boolean {
    return this.presentations.some((p) => p.courseId === courseId)
  }

  private assertEditable(course: MockCourse): void {
    if (this.isInSession(course.id)) throw new ApiError(409, 'COURS_VERROUILLE')
    if (course.archive) throw new ApiError(409, 'COURS_ARCHIVE')
  }

  private toStructureDto(course: MockCourse): StructureCoursDto {
    const version = currentVersion(course)
    return {
      cours_id: course.id,
      titre: course.titre,
      id_version: version ? versionIdOf(course, version) : undefined,
      version: version?.numero ?? 0,
      origine: version?.origine ?? 'IMPORT',
      id_version_source: version?.idVersionSource ?? null,
      page_count: version?.pages.length ?? 0,
      verrouille: this.isInSession(course.id),
      archive: course.archive,
      insertions: course.insertions.map(
        (i): InsertionDto => ({
          id: i.id,
          type: i.type,
          titre: i.titre,
          nb_questions: i.nbQuestions,
          after_page: i.apresPage,
          ordre: i.ordre,
        }),
      ),
    }
  }

  private persistCourses(): void {
    this.write(STORAGE_KEYS.courses, this.courses)
  }

  private requireSession(): string {
    if (!this.sessionTeacherId) throw new ApiError(401, 'JWT_ABSENT_OU_EXPIRE')
    return this.sessionTeacherId
  }

  private async simulateNetwork(factor = 1): Promise<void> {
    const jitter = 0.5 + Math.random()
    const delay = Math.round(this.latencyMs * factor * jitter)
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay))
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new ApiError(NETWORK_STATUS, 'RESEAU', 'Navigateur hors ligne')
    }
  }

  private persistPresentations(): void {
    this.write(STORAGE_KEYS.presentations, this.presentations)
  }

  private read<T>(key: string): T | null {
    try {
      const raw = this.storage?.getItem(key)
      return raw ? (JSON.parse(raw) as T) : null
    } catch {
      return null
    }
  }

  private write(key: string, value: unknown): void {
    try {
      this.storage?.setItem(key, JSON.stringify(value))
    } catch {
      // Stockage indisponible (mode privé, quota) : le mock reste fonctionnel en mémoire.
    }
  }
}

/** Le serveur refait toutes les vérifications (CA7) : jamais seulement celles du client. Renvoie le code d'erreur. */
function questionDtoError(question: QuestionDto): string | null {
  if (question.enonce.trim().length === 0) return 'CHAMP_OBLIGATOIRE'
  if (!Number.isInteger(question.dureeSecondes) || question.dureeSecondes <= 0) return 'DUREE_INVALIDE'

  if (question.type === 'QCM') {
    const configuration = question.configuration as { options: { label: string; correct: boolean }[]; choixMultiple: boolean }
    if (configuration.options.length < 2 || configuration.options.length > 8) return 'QCM_NB_OPTIONS_INVALIDE'
    if (configuration.options.some((option) => option.label.trim().length === 0)) return 'CHAMP_OBLIGATOIRE'
    const correctCount = configuration.options.filter((option) => option.correct).length
    if (correctCount === 0) return 'QCM_AUCUNE_BONNE_REPONSE'
    if (!configuration.choixMultiple && correctCount > 1) return 'QCM_CHOIX_MULTIPLE_REQUIS'
    return null
  }

  const configuration = question.configuration as { reponsesAcceptees: string[]; note: boolean }
  if (configuration.note && configuration.reponsesAcceptees.every((answer) => answer.trim().length === 0)) {
    return 'LIBRE_REPONSE_REQUISE'
  }
  return null
}

/** CU1.7 : toutes les erreurs du quiz modifié, une par champ, comme la 400 `VALIDATION` du back-end. */
export function quizUpdateDetails(input: QuizUpdateDto, existingIds: Set<string>): ApiErrorDetail[] {
  const details: ApiErrorDetail[] = []
  if (input.titre.trim().length === 0) details.push({ champ: 'titre', code: 'CHAMP_OBLIGATOIRE' })
  const duration = input.dureeDefautSecondes
  if (!Number.isInteger(duration) || duration < MIN_DURATION_SECONDS || duration > MAX_DURATION_SECONDS) {
    details.push({ champ: 'dureeDefaut', code: 'DUREE_INVALIDE' })
  }
  if (input.questions.length === 0) details.push({ champ: 'questions', code: 'QUIZ_SANS_QUESTION' })
  const seen = new Set<string>()
  input.questions.forEach((question, index) => {
    const code = questionDtoError(question)
    if (code) details.push({ champ: `questions[${index}]`, code })
    if (question.idQuestion === undefined) return
    if (!existingIds.has(question.idQuestion) || seen.has(question.idQuestion)) {
      details.push({ champ: `questions[${index}].idQuestion`, code: 'CHAMP_INVALIDE' })
    }
    seen.add(question.idQuestion)
  })
  return details
}

/** Contenu fictif d'un quiz des données de démonstration (seuls son titre et son nombre de questions sont connus). */
function demoQuizContent(courseId: string, quizId: string, titre: string, count: number): MockQuizContent {
  return {
    id: quizId,
    courseId,
    titre,
    dureeDefautSecondes: 30,
    questions: Array.from({ length: count }, (_, index) => ({
      idQuestion: `${quizId}-q${index + 1}`,
      type: 'QCM' as const,
      enonce: `Question ${index + 1} de « ${titre} »`,
      dureeSecondes: 30,
      configuration: {
        options: [
          { id: 'a', label: 'Bonne réponse', correct: true },
          { id: 'b', label: 'Mauvaise réponse', correct: false },
        ],
        choixMultiple: false,
      },
    })),
  }
}

function currentVersion(course: MockCourse) {
  return course.versions.find((v) => v.estCourante)
}

function versionIdOf(course: MockCourse, version: MockVersion): string {
  return version.id ?? `${course.id}-v${version.numero}`
}

function slugify(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'cours'
  )
}
