export type Gender = 'MALE' | 'FEMALE' | 'OTHER'

export type Intention = 'RELATIONSHIP' | 'CASUAL' | 'INTERCULTURAL' | 'NEW_EXPERIENCES'

export type Role = 'USER' | 'ADMIN' | 'DEV'

export interface User {
  id: string
  email: string
  role: Role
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
  photos: Photo[]
}

export interface ProfileUpdateInput {
  name: string
  birthdate: string
  gender: Gender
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
}

export interface LastMessagePreview {
  body: string
  createdAt: string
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
}

export interface MessagesPage {
  messages: ChatMessage[]
  nextCursor?: string | null
}

export interface AuthResponse {
  accessToken: string
}

export interface RegisterResponse {
  id: string
  email: string
  devVerificationCode?: string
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

export interface BannedWord {
  id: string
  term: string
  createdAt: string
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
  systemPrompt?: string
  replyDelayMinMs?: number
  replyDelayMaxMs?: number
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
  archetype: string
  personality: string
  backstory: string
  motivation: string
  secrets: string
  systemPrompt: string
  replyDelayMinMs: number
  replyDelayMaxMs: number
  active: boolean
  updatedAt: string | null
}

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
