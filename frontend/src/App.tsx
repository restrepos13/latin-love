import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './components/ProtectedRoute'
import { RequireRole } from './components/RequireRole'
import { RequireUserRole } from './components/RequireUserRole'
import { LandingPage } from './pages/LandingPage'
import { RegisterPage } from './pages/RegisterPage'
import { LoginPage } from './pages/LoginPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { StaffLoginPage } from './pages/StaffLoginPage'
import { OAuthCallbackPage } from './pages/OAuthCallbackPage'
import { VerifyEmailPage } from './pages/VerifyEmailPage'
import { AcceptStaffInvitePage } from './pages/AcceptStaffInvitePage'
import { ClaimAccountPage } from './pages/ClaimAccountPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { DiscoverPage } from './pages/DiscoverPage'
import { ExplorePage } from './pages/ExplorePage'
import { ProfileDetailPage } from './pages/ProfileDetailPage'
import { LikesPage } from './pages/LikesPage'
import { MatchesPage } from './pages/MatchesPage'
import { ProfilePage } from './pages/ProfilePage'
import { NotificationsPage } from './pages/NotificationsPage'
import { CommunityPage } from './pages/CommunityPage'
import { SettingsPage } from './pages/SettingsPage'
import { AdminPage } from './pages/AdminPage'
import { NpcEditorPage } from './pages/NpcEditorPage'
import { AuditChatPage } from './pages/AuditChatPage'
import { ImageGenPage } from './pages/ImageGenPage'
import { AiUsagePage } from './pages/AiUsagePage'
import { HandoffsPage } from './pages/HandoffsPage'
import { SupportPage } from './pages/SupportPage'
import { BugsPage } from './pages/BugsPage'
import { CampaignsPage } from './pages/CampaignsPage'
import { EventsPage } from './pages/EventsPage'
import { EventsComingSoonPage } from './pages/EventsComingSoonPage'
import { AdvancedFeaturesPage } from './pages/AdvancedFeaturesPage'
import { LanguagesPage } from './pages/LanguagesPage'
import { CookiePolicyPage, PrivacyPage, TermsPage } from './pages/LegalPage'
import { ReportsPage } from './pages/admin/ReportsPage'
import { NpcsPage } from './pages/admin/NpcsPage'
import { BannedWordsPage } from './pages/admin/BannedWordsPage'
import { UsersPage } from './pages/admin/UsersPage'
import { UserActivityPage } from './pages/admin/UserActivityPage'
import { ChatModerationPage } from './pages/admin/ChatModerationPage'
import { NpcConversationsPage } from './pages/admin/NpcConversationsPage'
import { AnalyticsPage } from './pages/admin/AnalyticsPage'
import { AuditLogPage } from './pages/admin/AuditLogPage'
import { AccountClaimsPage } from './pages/admin/AccountClaimsPage'
import { SystemSettingsPage } from './pages/admin/SystemSettingsPage'
import { LegalDocumentsPage } from './pages/admin/LegalDocumentsPage'
import { PrivacyTravelPage } from './pages/PrivacyTravelPage'
import { SecurityPage } from './pages/SecurityPage'
import { CupidoIaPage } from './pages/CupidoIaPage'
import { AfinidadCupidoPage } from './pages/AfinidadCupidoPage'
import { DecorativeBotsPage } from './pages/DecorativeBotsPage'
import { StaffPage } from './pages/admin/StaffPage'
import { TwoFactorPage } from './pages/admin/TwoFactorPage'
import { CookieConsentBanner } from './components/CookieConsentBanner'
import { useAuthStore } from './stores/authStore'

export default function App() {
  const accessToken = useAuthStore((state) => state.accessToken)
  const user = useAuthStore((state) => state.user)
  const fetchMe = useAuthStore((state) => state.fetchMe)

  useEffect(() => {
    if (accessToken && !user) {
      fetchMe().catch(() => {})
    }
  }, [accessToken, user, fetchMe])

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        {/* Públicas a propósito: tienen que poder consultarse sin cuenta. */}
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/cookies" element={<CookiePolicyPage />} />
        <Route path="/staff-login" element={<StaffLoginPage />} />
        <Route path="/oauth-callback" element={<OAuthCallbackPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/staff-invite/:token" element={<AcceptStaffInvitePage />} />
        <Route path="/reclamar-cuenta" element={<ClaimAccountPage />} />

        <Route
          path="/onboarding"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <OnboardingPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/discover"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <DiscoverPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/discover/:userId"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <ProfileDetailPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/explore"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <ExplorePage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/likes"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <LikesPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/matches"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <MatchesPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/matches/:matchId"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <MatchesPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <ProfilePage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <NotificationsPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/community"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <CommunityPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/events"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <EventsComingSoonPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/advanced-features"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <AdvancedFeaturesPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/idiomas"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <LanguagesPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/privacidad"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <PrivacyTravelPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/seguridad"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <SecurityPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/cupido-ia"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <CupidoIaPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/afinidad-cupido"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <AfinidadCupidoPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <RequireUserRole>
                <SettingsPage />
              </RequireUserRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <RequireRole roles={['ADMIN', 'DEV']}>
                <AdminPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/reports"
          element={
            <ProtectedRoute>
              <RequireRole roles={['ADMIN', 'DEV']}>
                <ReportsPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/npcs"
          element={
            <ProtectedRoute>
              <RequireRole roles={['ADMIN', 'DEV']}>
                <NpcsPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/npc-conversations"
          element={
            <ProtectedRoute>
              <RequireRole roles={['ADMIN', 'DEV']}>
                <NpcConversationsPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute>
              <RequireRole roles={['ADMIN', 'DEV']}>
                <UsersPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/users/:id/activity"
          element={
            <ProtectedRoute>
              <RequireRole roles={['ADMIN', 'DEV']}>
                <UserActivityPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/matches/:id"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <ChatModerationPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/analytics"
          element={
            <ProtectedRoute>
              <RequireRole roles={['ADMIN', 'DEV']}>
                <AnalyticsPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/audit-log"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <AuditLogPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/account-claims"
          element={
            <ProtectedRoute>
              <RequireRole roles={['ADMIN', 'DEV']}>
                <AccountClaimsPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <SystemSettingsPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/legal"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <LegalDocumentsPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/banned-words"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <BannedWordsPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/npcs/new"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <NpcEditorPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/npcs/:id/edit"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <NpcEditorPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/audit"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <AuditChatPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/ai-usage"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <AiUsagePage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/handoffs"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <HandoffsPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/support"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <SupportPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/image-gen"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <ImageGenPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/bugs"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <BugsPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/campaigns"
          element={
            <ProtectedRoute>
              <RequireRole roles={['ADMIN', 'DEV']}>
                <CampaignsPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/events"
          element={
            <ProtectedRoute>
              <RequireRole roles={['ADMIN', 'DEV']}>
                <EventsPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/decorative-bots"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <DecorativeBotsPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/staff"
          element={
            <ProtectedRoute>
              <RequireRole roles={['DEV']}>
                <StaffPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/2fa"
          element={
            <ProtectedRoute>
              <RequireRole roles={['ADMIN', 'DEV']}>
                <TwoFactorPage />
              </RequireRole>
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <CookieConsentBanner />
    </BrowserRouter>
  )
}
