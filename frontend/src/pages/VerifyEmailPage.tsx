import { Link, useSearchParams } from 'react-router-dom'

const COPY: Record<string, { title: string; message: string }> = {
  success: {
    title: '¡Correo verificado!',
    message: 'Tu cuenta ya está activa. Ahora puedes iniciar sesión.',
  },
  expired: {
    title: 'El enlace expiró',
    message: 'Este enlace de verificación ya venció. Solicita uno nuevo desde el login.',
  },
  invalid: {
    title: 'Enlace inválido',
    message: 'No pudimos verificar tu correo con este enlace. Solicita uno nuevo desde el login.',
  },
}

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const status = searchParams.get('status') ?? 'invalid'
  const copy = COPY[status] ?? COPY.invalid

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-50 px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 text-center shadow-lg">
        <h1 className="text-2xl font-extrabold text-brand-600">{copy.title}</h1>
        <p className="mt-3 text-gray-600">{copy.message}</p>
        <Link
          to="/login"
          className="mt-6 inline-block rounded-lg bg-brand-500 px-4 py-2 font-semibold text-white hover:bg-brand-600"
        >
          Ir a iniciar sesión
        </Link>
      </div>
    </div>
  )
}
