export type Gender = 'MALE' | 'FEMALE' | 'TRANS' | 'OTHER'

// Distinta de Gender a propósito: quién soy vs. a quién me atrae. Nullable —
// nadie queda obligado a declararla.
export type Orientation = 'HETEROSEXUAL' | 'HOMOSEXUAL' | 'BISEXUAL' | 'OTHER'

export type Intention = 'RELATIONSHIP' | 'CASUAL' | 'INTERCULTURAL' | 'NEW_EXPERIENCES'

export type Role = 'USER' | 'ADMIN' | 'DEV'

export interface User {
  id: string
  email: string
  role: Role
  phone?: string | null
  emailVerified?: boolean
  selfieVerifiedAt?: string | null
  idVerifiedAt?: string | null
  termsAcceptedAt?: string | null
  createdAt?: string
}

export interface Photo {
  id: string
  url: string
  isPrimary: boolean
}

export interface Interest {
  id: string
  label: string
}

export interface Profile {
  id: string
  name: string
  birthdate: string
  gender: Gender
  orientation: Orientation | null
  bio: string
  country: string | null
  city: string | null
  lat: number | null
  lng: number | null
  preferredGenders: Gender[]
  minAge: number
  maxAge: number
  maxDistanceKm: number
  interestIds: string[]
  customTags: string[]
  intentions: Intention[]
  primaryLanguage: string | null
  otherLanguages: string[]
  requireVerifiedMatches: boolean
  // "Idiomas y traducción" y "Privacidad y viajes". No se envían en
  // ProfileUpdateInput a propósito: tienen endpoints propios
  // (PATCH /profile/me/translation, /privacy, PUT|DELETE /profile/me/travel)
  // para que guardar el perfil desde otra pantalla no los pise.
  autoTranslate: boolean
  showOriginalAlways: boolean
  discoverable: boolean
  travelCity: string | null
  travelCountry: string | null
  travelLat: number | null
  travelLng: number | null
  photos: Photo[]
}

export interface BlockedUser {
  blockedUserId: string
  name: string
  createdAt: string
}

export interface CitySuggestion {
  id: string
  name: string
  countryCode: string
  countryName: string
  lat: number
  lng: number
}

export interface ProfileUpdateInput {
  name: string
  birthdate: string
  gender: Gender
  orientation?: Orientation | null
  bio: string
  country?: string
  city?: string
  lat?: number
  lng?: number
  preferredGenders: Gender[]
  minAge: number
  maxAge: number
  maxDistanceKm: number
  interestIds: string[]
  customTags: string[]
  intentions: Intention[]
  primaryLanguage?: string
  otherLanguages: string[]
  requireVerifiedMatches: boolean
}

export interface Candidate {
  id: string
  name: string
  age: number
  bio: string
  photos: Photo[]
  distanceKm?: number
  sharedInterests: string[]
  country?: string
  city?: string
  sharedIntentions: Intention[]
  sharedLanguages: string[]
}

export type Affinity = 'LOW' | 'MEDIUM' | 'HIGH'

export interface ProfileDetail {
  id: string
  name: string
  age: number
  bio: string
  photos: Photo[]
  country?: string
  city?: string
  interests: string[]
  intentions: Intention[]
  languages: string[]
  affinity: Affinity
}

export interface LikeCard {
  id: string
  name: string
  country?: string
  city?: string
  photos: Photo[]
  interests: string[]
  affinity: Affinity
}

export interface LikesResponse {
  items: LikeCard[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}

export type SwipeAction = 'LIKE' | 'PASS'

export interface MatchedUser {
  id: string
  name: string
  photoUrl: string | null
  isOnline: boolean
  country: string | null
  city: string | null
  primaryLanguage: string | null
}

export interface LastMessagePreview {
  body: string
  createdAt: string
  senderId: string
  translatedBody?: string | null
}

export type MatchStatus = 'PENDING' | 'ACTIVE'

export interface Match {
  id: string
  status: MatchStatus
  unreadCount: number
  otherUser: MatchedUser
  lastMessage?: LastMessagePreview
}

export interface SwipeResult {
  matched: boolean
  match?: Match
}

export interface ChatMessage {
  id: string
  matchId: string
  senderId: string
  body: string
  createdAt: string
  readAt: string | null
  translatedBody: string | null
  translatedLang: string | null
}

export interface MessagesPage {
  messages: ChatMessage[]
  nextCursor?: string | null
}

export interface AuthResponse {
  accessToken: string
}

// Respuesta de POST /auth/staff-login cuando la cuenta tiene 2FA activado —
// en vez de accessToken, trae un pendingToken para el segundo paso
// (POST /auth/staff-login/2fa). setupRequired es la otra rama posible: la
// contraseña fue correcta pero el interruptor "Exigir 2FA a todo el staff"
// está prendido y esta cuenta todavía no lo configuró.
export interface StaffLoginResponse {
  accessToken?: string
  requires2FA?: boolean
  pendingToken?: string
  setupRequired?: boolean
}

export interface TwoFactorStatus {
  enabled: boolean
  backupCodesRemaining: number
}

export interface TwoFactorSetupResponse {
  secret: string
  qrCodeDataUrl: string
}

export interface TwoFactorBackupCodesResponse {
  backupCodes: string[]
}

export interface RegisterResponse {
  id: string
  email: string
  accessToken: string
}

export interface RequestPasswordResetResponse {
  message: string
  devResetCode?: string
}

export type ReportStatus = 'PENDING' | 'REVIEWED'

export interface Report {
  id: string
  reason: string
  status: ReportStatus
  createdAt: string
  reporter: { id: string; email: string }
  targetUser: { id: string; email: string; suspendedAt: string | null }
}

export interface ReportsResponse {
  items: Report[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}

export interface BannedWord {
  id: string
  term: string
  createdAt: string
}

export type BugStatus = 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'IGNORED'

export type CampaignChannel = 'EMAIL' | 'WHATSAPP'
export type CampaignStatus = 'DRAFT' | 'SENDING' | 'COMPLETED' | 'CANCELED'
export type RecipientStatus = 'PENDING' | 'SENDING' | 'SENT' | 'FAILED' | 'SKIPPED'
export type TemplateCategory = 'ANNOUNCEMENT' | 'PROMOTION' | 'REMINDER' | 'PLATFORM_UPDATE' | 'OTHER'

export interface EmailTemplate {
  id: string
  name: string
  category: TemplateCategory
  subject: string
  heading: string
  bodyParagraphs: string[]
  ctaLabel: string | null
  ctaUrl: string | null
  isAiGenerated: boolean
  createdAt: string
  updatedAt: string
}

export interface AudienceFilter {
  genders?: Gender[]
  minMatches?: number
  maxMatches?: number
  npcUserId?: string
}

export interface Campaign {
  id: string
  name: string
  channel: CampaignChannel
  status: CampaignStatus
  subject: string | null
  audience: AudienceFilter | null
  sendRatePerMinute: number
  createdAt: string
  startedAt: string | null
  completedAt: string | null
  recipientCounts: Partial<Record<RecipientStatus, number>>
}

export interface CampaignEmailGenerateResult {
  subject: string
  heading: string
  bodyParagraphs: string[]
  ctaLabel?: string
  ctaUrl?: string
}

export interface CampaignPreview {
  channel: CampaignChannel
  html?: string
  templateSid?: string
  variables?: Record<string, string>
}

export type AccountClaimStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED'

export interface AccountClaim {
  id: string
  name: string
  email: string
  message: string
  status: AccountClaimStatus
  userId: string | null
  rejectionReason: string | null
  reviewedByUserId: string | null
  reviewedAt: string | null
  createdAt: string
}

export interface ErrorLogSummary {
  id: string
  message: string
  path: string | null
  method: string | null
  userId: string | null
  createdAt: string
  status: BugStatus
  occurrenceCount: number
  lastSeenAt: string
}

export interface ErrorLogEntry extends ErrorLogSummary {
  stack: string | null
}

export type HandoffStatus = 'PENDING' | 'SENDING' | 'SENT' | 'FAILED'

export type StaffRole = 'USER' | 'ADMIN' | 'DEV'

export interface StaffMember {
  id: string
  email: string
  name: string | null
  role: StaffRole
  createdAt: string
  twoFactorEnabled: boolean
}

export interface StaffInviteSummary {
  id: string
  email: string
  role: 'ADMIN' | 'DEV'
  createdAt: string
  expiresAt: string
}

export interface StaffListResponse {
  staff: StaffMember[]
  invites: StaffInviteSummary[]
}

export interface HandoffSummary {
  id: string
  status: HandoffStatus
  attempts: number
  error: string | null
  sentAt: string | null
  createdAt: string
  matchId: string
  npcName: string | null
  realUserName: string | null
}

export interface HandoffPayload {
  npc: { name: string | null; archetype: string | null; characterCode?: string | null }
  realUser: { id: string; name: string | null; city: string | null; country: string | null; primaryLanguage: string | null }
  contactPhoneShared: string | null
  trust: number
  interest: number
  comfort: number
  summary: string | null
  keyFacts: string[]
  promises: string[]
  sharedAt: string
}

export interface HandoffDetail extends HandoffSummary {
  relationshipId: string
  npcUserId: string
  realUserId: string
  payload: HandoffPayload
}

export type SupportThreadStatus = 'OPEN' | 'RESOLVED'

export interface SupportMessage {
  id: string
  fromUser: boolean
  body: string
  createdAt: string
}

export interface SupportThread {
  id: string | null
  status: SupportThreadStatus
  messages: SupportMessage[]
}

export interface SupportThreadSummary {
  id: string
  status: SupportThreadStatus
  updatedAt: string
  userName: string
  lastMessage: SupportMessage | null
}

export interface SupportThreadDetail extends SupportThreadSummary {
  userEmail: string
  createdAt: string
  messages: SupportMessage[]
}

export interface NpcSummary {
  id: string
  email: string
  name: string | null
  createdAt: string
  messageCount: number
  lastActiveAt: string | null
  archetype: string | null
  active: boolean
  matchBehavior: NpcMatchBehavior
  photoUrl: string | null
  birthdate: string | null
  country: string | null
  city: string | null
  systemPrompt?: string
  replyDelayMinMs?: number
  replyDelayMaxMs?: number
}

export interface NpcConversationListEntry {
  userId: string
  name: string | null
  photoUrl: string | null
  trust: number
  phoneSharedAt: string | null
  updatedAt: string
}

export interface NpcPendingMatchEntry {
  queueId: string
  userId: string
  name: string | null
  email: string
  photoUrl: string | null
  dueAt: string
  createdAt: string
}

export type ReplyLength = 'short' | 'medium' | 'long'
export type Chronotype = 'early_bird' | 'night_owl' | 'flexible'

// 1. Estilo de conversación — niveles 0-5, 3 = neutral (un slider no tiene un
// estado "vacío" real, así que todo NPC nuevo arranca en el punto neutral).
export interface ConversationStyle {
  replyLength: ReplyLength
  questionFrequency: number
  emojiUsage: number
  formality: number
  sarcasm: number
  spontaneity: number
  energy: number
  regionalSlang: number
  abbreviations: number
  jokeFrequency: number
  topicInitiative: number
}

// 2. Gustos y desagrados (categoría libre + detalle).
export interface CategoryDetailItem {
  category: string
  detail: string
}

// 3. Nivel de conocimiento por tema — level: 0 (no sabe nada) a 5 (experto).
export interface KnowledgeTopic {
  topic: string
  level: number
}

// 8. Estilo de vida y horarios — solo chronotype mueve comportamiento real
// (latencia de respuesta); el resto es narrativo.
export interface Lifestyle {
  workSchedule: string
  sleepSchedule: string
  daysOff: string[]
  chronotype: Chronotype
  routines: string
}

// 10. Apariencia narrativa.
export interface Appearance {
  hair: string
  height: string
  style: string
  tattoos: string
  piercings: string
  distinctiveFeatures: string
  accessories: string
}

// 11. Red social inicial (narrativa, no vínculos reales a otros NPCs).
export interface SocialCircleEntry {
  type: string
  name: string
  description: string
}

// 12. Evento definitorio.
export interface DefiningEvent {
  title: string
  description: string
}

export interface NpcDetail {
  id: string
  email: string
  createdAt: string
  name: string
  birthdate: string
  gender: Gender
  bio: string
  country: string
  city: string
  interestIds: string[]
  customTags: string[]
  intentions: Intention[]
  primaryLanguage: string
  otherLanguages: string[]
  archetype: string
  personality: string
  backstory: string
  motivation: string
  secrets: string

  conversationStyle: ConversationStyle
  likes: CategoryDetailItem[]
  dislikes: CategoryDetailItem[]
  knowledgeTopics: KnowledgeTopic[]
  lifeGoals: string[]
  fears: string[]
  insecurities: string[]
  appGoals: string[]
  boundaryTopics: string[]
  discomfortTriggers: string[]
  lifestyle: Lifestyle
  mutableTraits: string[]
  immutableTraits: string[]
  appearance: Appearance
  socialCircle: SocialCircleEntry[]
  definingEvents: DefiningEvent[]

  systemPrompt: string
  replyDelayMinMs: number
  replyDelayMaxMs: number
  active: boolean
  matchBehavior: NpcMatchBehavior
  // Número que este personaje entrega cuando confía lo suficiente, y el umbral
  // (0-100) que hace falta. La confianza se lleva por persona, no por personaje.
  contactPhone: string
  phoneTrustThreshold: number
  // Código de 8 dígitos que el equipo de Sara asigna a este personaje (ver
  // backend/docs/sara-integration.md) — vacío si todavía no se lo han dado.
  saraCharacterCode: string
  updatedAt: string | null
}

export type NpcMatchBehavior = 'FEATURED_MATCH' | 'DECORATIVE_REJECT'

export type NpcDraft = Omit<NpcDetail, 'id' | 'email' | 'createdAt' | 'updatedAt'>

export interface NpcMetrics {
  matchesTotal: number
  matchesActive: number
  matchesPending: number
  messagesSent: number
  messagesReceived: number
  likesReceived: number
  avgReplyLatencyMs: number | null
  lastActiveAt: string | null
}

export type NpcSuggestableFields =
  | 'name'
  | 'gender'
  | 'birthdate'
  | 'bio'
  | 'country'
  | 'city'
  | 'archetype'
  | 'personality'
  | 'backstory'
  | 'motivation'
  | 'secrets'
  | 'conversationStyle'
  | 'likes'
  | 'dislikes'
  | 'lifestyle'
  | 'appearance'
  | 'mutableTraits'
  | 'immutableTraits'
  | 'lifeGoals'
  | 'fears'
  | 'insecurities'
  | 'appGoals'
  | 'boundaryTopics'
  | 'discomfortTriggers'
  | 'knowledgeTopics'
  | 'definingEvents'
  | 'socialCircle'

export interface NpcSuggestResponse {
  suggestions: Partial<Pick<NpcDraft, NpcSuggestableFields>>
  inconsistencies: string[]
}

export interface EventSummary {
  id: string
  title: string
  description: string
  location: string
  startsAt: string
  imageUrl: string | null
}

export type EventCategory = 'SOLTEROS' | 'DIVORCIADOS' | 'AMISTAD' | 'NEGOCIOS'

export interface EventItem extends EventSummary {
  active: boolean
  createdByUserId: string
  createdAt: string
  updatedAt: string
  category?: EventCategory | null
  country?: string | null
  capacity?: number | null
}

export interface EventInput {
  title: string
  description: string
  location: string
  startsAt: string
  imageUrl?: string
  active: boolean
  category?: EventCategory | null
  country?: string | null
  capacity?: number | null
}

export interface EventOrganizer {
  id: string
  name: string
  photoUrl: string | null
}

/** Lo que devuelve GET /events (browsing público) — distinto del CRUD admin en EventItem. */
export interface EventListItem extends EventSummary {
  category: EventCategory | null
  country: string | null
  capacity: number | null
  organizer: EventOrganizer | null
}

export interface ExploreResponse {
  items: Candidate[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}

export type NotificationType =
  | 'MATCH'
  | 'MESSAGE'
  | 'LIKE'
  | 'MESSAGE_REQUEST'
  | 'PENDING_MATCH'
  | 'RECOMMENDATION'
  | 'MISSED_LIKE'

export interface AppNotification {
  id: string
  userId: string
  type: NotificationType
  title: string
  body: string
  // Presentes solo si `body` viene de una plantilla con nombre/variable (ver
  // backend/src/lib/notificationTemplates.ts) — null para contenido literal
  // real (MESSAGE: el texto de un mensaje de verdad, que nunca se retraduce).
  // Cuando existen, el frontend los usa para re-renderizar `body` en el
  // idioma de UI actualmente elegido en vez de mostrar el valor de `body` tal
  // cual (que viene renderizado en el idioma que la persona tiene guardado
  // como Profile.primaryLanguage, no necesariamente el mismo).
  bodyKey: string | null
  bodyParams: Record<string, string | number> | null
  linkPath: string | null
  read: boolean
  createdAt: string
}

export interface NotificationsResponse {
  items: AppNotification[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}

export interface AuditChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface AiUsageFeatureStat {
  feature: string
  costUsd: number
  calls: number
}

export interface AiUsageModelStat {
  model: string
  costUsd: number
  calls: number
  hasPricing: boolean
}

export interface AiUsagePeriodPoint {
  period: string
  costUsd: number
  calls: number
}

export interface AiUsageLogEntry {
  id: string
  feature: string
  model: string
  inputTokens: number
  outputTokens: number
  estimatedCostUsd: number
  createdAt: string
}

export interface AiUsageResponse {
  totalCostUsd: number
  totalCalls: number
  unpricedCalls: number
  byFeature: AiUsageFeatureStat[]
  byModel: AiUsageModelStat[]
  byDay: AiUsagePeriodPoint[]
  byWeek: AiUsagePeriodPoint[]
  byMonth: AiUsagePeriodPoint[]
  bySemester: AiUsagePeriodPoint[]
  byYear: AiUsagePeriodPoint[]
  recent: AiUsageLogEntry[]
}

export interface CommunityAuthorSummary {
  id: string
  name: string
  photoUrl: string | null
  country: string | null
  city: string | null
  isOnline: boolean
}

export interface CommunityQuestion {
  id: string
  question: string
  answer: string
  createdAt: string
  author: CommunityAuthorSummary
  likeCount: number
  commentCount: number
  likedByMe: boolean
  savedByMe: boolean
  isMine: boolean
}

export interface CommunityQuestionsResponse {
  items: CommunityQuestion[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}

export interface CommunityComment {
  id: string
  body: string
  createdAt: string
  author: { id: string; name: string; photoUrl: string | null }
  isMine: boolean
}

export interface CupidoAdvice {
  headline: string
  description: string
  tips: [string, string, string]
}

export interface ExpandTipResult {
  text: string
}

export type CupidoSeekingType = 'seria' | 'casual' | 'amistad'
export type CupidoIdealWeekend = 'aventura' | 'cena' | 'casa'
export type CupidoPartnerValue = 'lealtad' | 'humor' | 'ambicion'
export type CupidoWantsKids = 'si' | 'no' | 'quizas'

export interface CupidoAffinityQuizInput {
  seekingType: CupidoSeekingType
  idealWeekend: CupidoIdealWeekend
  partnerValue: CupidoPartnerValue
  wantsKids: CupidoWantsKids
}

export interface CupidoRecommendationPhoto {
  url: string
  isPrimary: boolean
  order: number
}

export interface CupidoRecommendationCard {
  id: string
  name: string
  age: number
  bio: string | null
  photos: CupidoRecommendationPhoto[]
  country?: string | null
  city?: string | null
  sharedInterests: string[]
  isFeatured: boolean
  affinityPercent: number
}

export interface CupidoRecommendationsResponse {
  items: CupidoRecommendationCard[]
  total: number
}

export interface AuditLogEntry {
  id: string
  actorId: string
  actorEmail: string
  actorRole: 'USER' | 'ADMIN' | 'DEV'
  action: string
  targetType: string | null
  targetId: string | null
  targetLabel: string | null
  metadata: Record<string, unknown> | null
  createdAt: string
}

export interface AuditLogResponse {
  items: AuditLogEntry[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
  availableActions: string[]
}

export interface AnalyticsOverview {
  windowDays: number
  signups: { total: number; byDay: { date: string; count: number }[] }
  onboarding: { completedProfiles: number; totalRegistered: number; rate: number | null }
  swipes: { total: number; likes: number; passes: number; byDay: { date: string; likes: number; passes: number }[] }
  matches: { total: number; byDay: { date: string; count: number }[] }
  messages: { total: number; byDay: { date: string; count: number }[] }
  activeUsers: { dau: number; wau: number; mau: number }
  retention: {
    d1: { cohortSize: number; retained: number; rate: number | null }
    d7: { cohortSize: number; retained: number; rate: number | null }
    d30: { cohortSize: number; retained: number; rate: number | null }
  }
  community: { questions: number; comments: number; likes: number }
  demographics: {
    gender: { gender: string; count: number }[]
    countryActivity: { country: string; count: number }[]
    intentions: { intention: string; count: number }[]
  }
  featuredNpcByCountry: { country: string; messageCount: number; userCount: number }[]
  funnel: {
    total: number
    neverStarted: number
    startedIncomplete: number
    completedNoActivity: number
    reachedDiscover: number
  }
  signupSources: { source: string; count: number }[]
}

export type FunnelStage = 'neverStarted' | 'startedIncomplete' | 'completedNoActivity' | 'reachedDiscover'

export interface FunnelStageUser {
  id: string
  email: string
  name: string | null
  createdAt: string
}

export interface CountryDetail {
  country: string
  totalProfiles: number
  gender: { gender: string; count: number }[]
  intentions: { intention: string; count: number }[]
}

export interface AdminMatchParticipant {
  id: string
  name: string | null
  isNpc: boolean
}

export interface AdminMatchSummary {
  id: string
  status: 'PENDING' | 'ACTIVE'
  createdAt: string
  unmatchedAt: string | null
  messageCount: number
  otherUser: AdminMatchParticipant
}

export interface AdminMatchMessage {
  id: string
  senderId: string
  body: string
  translatedBody: string | null
  translatedLang: string | null
  createdAt: string
  readAt: string | null
}

export interface AdminMatchDetail {
  id: string
  status: 'PENDING' | 'ACTIVE'
  userA: AdminMatchParticipant
  userB: AdminMatchParticipant
  messages: AdminMatchMessage[]
}

export interface UserActivityTimelineItem {
  type: string
  at: string
  summary: string
  metadata?: Record<string, unknown>
}

export interface UserActivityResponse {
  user: {
    id: string
    email: string
    role: 'USER' | 'ADMIN' | 'DEV'
    isNpc: boolean
    emailVerified: boolean
    suspendedAt: string | null
    createdAt: string
    profile: { name: string; country: string | null; city: string | null } | null
  }
  counts: {
    swipesSent: number
    likesSent: number
    swipesReceived: number
    likesReceived: number
    matches: number
    messagesSent: number
    reportsMade: number
    reportsReceived: number
    blocksMade: number
    blocksReceived: number
    communityQuestions: number
    communityComments: number
    communityLikes: number
  }
  timeline: UserActivityTimelineItem[]
}
