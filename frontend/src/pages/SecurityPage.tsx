import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { AppShell } from '../components/AppShell'
import { api } from '../lib/api'
import { useAuthStore } from '../stores/authStore'
import { useToastStore } from '../stores/toastStore'
import type { BlockedUser } from '../types'

/* ─── Iconos ──────────────────────────────────────────────────────────────
   Inline y no emoji: el diseño usa pictogramas de trazo dentro de un cuadro
   redondeado, y los emoji cambian de forma según el sistema operativo. */

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <path d="m5 13 4 4L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.7l1-1.7h7.6l1 1.7h1.7A2.5 2.5 0 0 1 21 8.5v8A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="12" cy="12.5" r="3.2" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  )
}

function IdIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="8.5" cy="11" r="2.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M14 10h4M14 14h4M5 16c.6-1.5 2-2.2 3.5-2.2S11.4 14.5 12 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10.5 18.5h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <path d="M12 3l7 2.8v5.4c0 4.4-3 8.2-7 9.3-4-1.1-7-4.9-7-9.3V5.8z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="m9.2 12 2 2 3.6-3.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 11v5.5M12 7.8v.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function GuideIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <rect x="4" y="3" width="16" height="18" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function HeartIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path d="M12 20s-7.4-4.8-7.4-9.7C4.6 7.6 6.9 5.5 9.5 5.5c1.6 0 2.5 1.4 2.5 1.4s.9-1.4 2.5-1.4c2.6 0 4.9 2.1 4.9 4.8C19.4 15.2 12 20 12 20Z" fill="currentColor" />
    </svg>
  )
}

/* ─── Piezas ─────────────────────────────────────────────────────────────── */

// Un nivel de verificación. `state` decide qué se muestra a la derecha: nada
// cuando ya está hecho (el icono verde ya lo comunica), o la acción.
function LevelTile({
  icon,
  iconClass,
  title,
  subtitle,
  state,
  onVerify,
}: {
  icon: ReactNode
  iconClass: string
  title: string
  subtitle: string
  state: 'done' | 'todo'
  onVerify?: () => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconClass}`}>
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-gray-900">{title}</p>
          {/* Sin `truncate`: los subtítulos del diseño no caben en una línea a
              este ancho y se cortaban a media palabra. Envolver es preferible a
              esconder la mitad de la frase. */}
          <p className="text-xs text-gray-500">{subtitle}</p>
        </div>
      </div>
      {state === 'todo' && (
        <button
          type="button"
          onClick={onVerify}
          className="shrink-0 text-sm font-semibold text-brand-600 hover:text-brand-700"
        >
          Verificar
        </button>
      )}
    </div>
  )
}

function ActionCard({
  icon,
  title,
  description,
  action,
  onClick,
}: {
  icon: ReactNode
  title: string
  description: string
  action: string
  onClick: () => void
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-gray-200 bg-white p-5">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-800 text-white">
        {icon}
      </span>
      <h3 className="mt-4 font-bold text-gray-900">{title}</h3>
      <p className="mt-1 flex-1 text-sm text-gray-500">{description}</p>
      <button
        type="button"
        onClick={onClick}
        className="mt-4 self-start rounded-lg bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-900"
      >
        {action}
      </button>
    </div>
  )
}

// Consejos reales, no un enlace muerto: es contenido que no depende de ninguna
// función pendiente, así que se muestra de verdad.
const SAFETY_TIPS = [
  {
    title: 'Desconfía de la prisa',
    body: 'Quien insiste en pasarse a otra app, pedir dinero o verte de inmediato suele tener un motivo. Una persona real acepta ir a tu ritmo.',
  },
  {
    title: 'Nunca envíes dinero',
    body: 'Ni préstamos, ni "una emergencia", ni inversiones. Es la estafa más común en apps de citas, y siempre empieza con una historia creíble.',
  },
  {
    title: 'Cuida tus datos',
    body: 'Tu dirección, tu lugar de trabajo, tu documento o tus claves no van en un chat. Nadie legítimo los necesita para conocerte.',
  },
  {
    title: 'Revisa las fotos',
    body: 'Si todas parecen de sesión profesional o no coinciden entre sí, sospecha. Pedir una foto espontánea del momento aclara mucho.',
  },
  {
    title: 'La primera cita, en público',
    body: 'Un lugar concurrido, transporte propio, y alguien que sepa dónde estás y a qué hora vuelves.',
  },
]

/* ─── Pantalla ───────────────────────────────────────────────────────────── */

export function SecurityPage() {
  const user = useAuthStore((state) => state.user)
  const pushToast = useToastStore((state) => state.push)

  const [blocked, setBlocked] = useState<BlockedUser[]>([])
  const [isLoadingBlocked, setIsLoadingBlocked] = useState(true)
  const [unblockingId, setUnblockingId] = useState<string | null>(null)
  const [showBlocked, setShowBlocked] = useState(false)
  const [showTips, setShowTips] = useState(false)

  useEffect(() => {
    api
      .get<BlockedUser[]>('/blocks')
      .then((res) => setBlocked(res.data))
      .catch(() => undefined)
      .finally(() => setIsLoadingBlocked(false))
  }, [])

  async function unblock(blockedUserId: string) {
    setUnblockingId(blockedUserId)
    try {
      await api.delete(`/blocks/${blockedUserId}`)
      setBlocked((current) => current.filter((item) => item.blockedUserId !== blockedUserId))
      pushToast({ title: 'Desbloqueado', body: 'Esa persona puede volver a aparecerte.' })
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined
      pushToast({ title: 'No se pudo desbloquear', body: message ?? 'Intenta de nuevo.' })
    } finally {
      setUnblockingId(null)
    }
  }

  function comingSoon(what: string) {
    pushToast({ title: 'Próximamente', body: `${what} todavía se está preparando.` })
  }

  // emailVerified puede faltar en sesiones guardadas antes de que el endpoint lo
  // devolviera; se asume verificado porque iniciar sesión ya lo exige.
  const emailDone = user?.emailVerified ?? true
  const phoneDone = Boolean(user?.phone)

  // Solo cuentan los niveles que la app puede otorgar hoy. Prometer una insignia
  // que depende de dos verificaciones inexistentes sería inalcanzable a
  // propósito, así que el contador refleja lo que de verdad se puede completar.
  const doneCount = [emailDone, phoneDone].filter(Boolean).length
  const allDone = doneCount === 2

  return (
    <AppShell>
      <main className="mx-auto max-w-5xl p-6">
        <div className="flex items-center gap-3">
          <Link
            to="/advanced-features"
            aria-label="Volver"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50"
          >
            ←
          </Link>
          <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">
            Seguridad y verificación
          </h1>
        </div>

        <section className="mt-5 flex flex-col gap-6 rounded-2xl bg-gradient-to-r from-brand-900 to-brand-800 px-7 py-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <p className="text-xs font-bold tracking-widest text-brand-200 uppercase">
              Centro de seguridad
            </p>
            <h2 className="mt-2 text-3xl font-extrabold text-white">Tu tranquilidad es primero</h2>
            <p className="mt-2 text-sm text-white/80">
              Herramientas para proteger tu identidad, conversar con confianza y tener citas más
              seguras.
            </p>
          </div>

          <div className="shrink-0 rounded-xl bg-white/10 p-5 lg:max-w-xs">
            <p className="font-bold text-white">
              {allDone ? 'Cuenta verificada' : 'Verificación pendiente'}
            </p>
            <p className="mt-1 text-xs text-white/75">
              {allDone
                ? 'Completaste las verificaciones disponibles. Te falta solo lo que aún estamos preparando.'
                : `Completa los ${2 - doneCount === 1 ? 'niveles' : 'dos niveles'} disponibles para dar más confianza a quien te escribe.`}
            </p>
            {!allDone && (
              <Link
                to="/settings"
                className="mt-3 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-brand-800 transition hover:bg-brand-50"
              >
                <HeartIcon />
                Completar verificación
              </Link>
            )}
          </div>
        </section>

        {/* El diseño traía "Tu experiencia de idioma" como encabezado, copiado de
            la pantalla de idiomas. Acá corresponde el nivel de verificación. */}
        <h2 className="mt-8 text-2xl font-extrabold tracking-tight text-gray-900">
          Tu nivel de verificación
        </h2>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <LevelTile
            icon={<CheckIcon />}
            iconClass={emailDone ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-100 text-gray-500'}
            title="Correo verificado"
            subtitle={emailDone ? 'Cuenta y contacto confirmados' : 'Sin confirmar'}
            state={emailDone ? 'done' : 'todo'}
            onVerify={() => comingSoon('La reverificación de correo')}
          />
          <LevelTile
            icon={<PhoneIcon />}
            iconClass={phoneDone ? 'bg-emerald-100 text-emerald-600' : 'bg-brand-600 text-white'}
            title="Teléfono verificado"
            subtitle={phoneDone ? 'Número confirmado por SMS' : 'Confirma que el número es tuyo'}
            state={phoneDone ? 'done' : 'todo'}
            onVerify={() => {
              window.location.href = '/settings'
            }}
          />
          <LevelTile
            icon={<CameraIcon />}
            iconClass="bg-brand-600 text-white"
            title="Selfie en video"
            subtitle="Confirma que apareces en tus fotografías"
            state="todo"
            onVerify={() => comingSoon('La verificación con selfie en video')}
          />
          <LevelTile
            icon={<IdIcon />}
            iconClass="bg-brand-900 text-white"
            title="Documento de identidad"
            subtitle="Máximo nivel de confianza"
            state="todo"
            onVerify={() => comingSoon('La verificación con documento')}
          />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <ActionCard
            icon={<ShieldIcon />}
            title="Cita segura"
            description="Comparte lugar, hora y contacto de confianza antes de encontrarte."
            action="Configurar cita"
            onClick={() => comingSoon('La cita segura')}
          />
          <ActionCard
            icon={<InfoIcon />}
            title="Reportar o bloquear"
            description="Controla quién puede contactarte. Los reportes son confidenciales."
            action={showBlocked ? 'Ocultar lista' : 'Ver bloqueados'}
            onClick={() => setShowBlocked((open) => !open)}
          />
          <ActionCard
            icon={<GuideIcon />}
            title="Consejos de seguridad"
            description="Reconoce perfiles falsos y evita compartir información sensible."
            action={showTips ? 'Cerrar la guía' : 'Leer la guía'}
            onClick={() => setShowTips((open) => !open)}
          />
        </div>

        {showBlocked && (
          <section className="mt-4 rounded-2xl border border-gray-200 bg-white p-5">
            <h3 className="font-bold text-gray-900">Personas bloqueadas</h3>
            <p className="mt-1 text-sm text-gray-500">
              No pueden escribirte ni aparecerte, y tú tampoco a ellas.
            </p>
            {isLoadingBlocked ? (
              <p className="mt-3 text-sm text-gray-400">Cargando...</p>
            ) : blocked.length === 0 ? (
              <p className="mt-3 text-sm text-gray-400">No has bloqueado a nadie.</p>
            ) : (
              <ul className="mt-3 divide-y divide-gray-100">
                {blocked.map((item) => (
                  <li key={item.blockedUserId} className="flex items-center justify-between gap-3 py-3">
                    <span className="text-sm text-gray-800">{item.name}</span>
                    <button
                      type="button"
                      onClick={() => void unblock(item.blockedUserId)}
                      disabled={unblockingId === item.blockedUserId}
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                    >
                      {unblockingId === item.blockedUserId ? 'Desbloqueando...' : 'Desbloquear'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 border-t border-gray-100 pt-3 text-xs text-gray-500">
              Para reportar o bloquear a alguien, abre su perfil o la conversación y usa el menú de
              opciones.
            </p>
          </section>
        )}

        {showTips && (
          <section className="mt-4 rounded-2xl border border-gray-200 bg-white p-5">
            <h3 className="font-bold text-gray-900">Consejos de seguridad</h3>
            <div className="mt-3 flex flex-col divide-y divide-gray-100">
              {SAFETY_TIPS.map((tip) => (
                <div key={tip.title} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-semibold text-gray-900">{tip.title}</p>
                  <p className="mt-0.5 text-sm text-gray-600">{tip.body}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-amber-50 px-5 py-4">
          <p className="text-sm text-amber-900">
            <span className="font-bold">¿Estás en una situación incómoda?</span>{' '}
            <span className="text-amber-800/80">
              Activa el modo de asistencia para avisar a tu contacto de confianza.
            </span>
          </p>
          <button
            type="button"
            onClick={() => comingSoon('El modo de asistencia')}
            className="shrink-0 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-amber-600"
          >
            Pedir asistencia
          </button>
        </section>
      </main>
    </AppShell>
  )
}
