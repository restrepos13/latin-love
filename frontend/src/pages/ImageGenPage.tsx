import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { Navbar } from '../components/Navbar'
import { api } from '../lib/api'

const ASPECT_RATIOS = ['1:1', '16:9', '21:9', '2:3', '3:2', '4:5', '5:4', '9:16', '9:21'] as const

// Debe coincidir con el máximo del schema del backend (admin.router.ts).
const MAX_PROMPT_LENGTH = 8000

// El prompt se manda como texto literal al modelo de imagen: si trae sintaxis
// de JSON, el modelo la "lee" como parte de la descripción. Detectarlo permite
// avisar antes de gastar una generación.
function looksStructured(text: string): boolean {
  return /^\s*[{[]/.test(text) || /"\s*:\s*"/.test(text)
}

export function ImageGenPage() {
  const [prompt, setPrompt] = useState('')
  const [negativePrompt, setNegativePrompt] = useState('')
  const [aspectRatio, setAspectRatio] = useState<(typeof ASPECT_RATIOS)[number]>('1:1')
  const [image, setImage] = useState<string | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isOptimizing, setIsOptimizing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Semilla que se ENVÍA (vacío = aleatoria) vs la que Bedrock reportó haber
  // usado. Fijar la primera con el valor de la segunda es lo que permite
  // volver al mismo personaje cambiando solo la escena.
  const [seed, setSeed] = useState('')
  const [lastSeed, setLastSeed] = useState<number | null>(null)
  // Qué texto vio realmente el modelo. Si el backend convirtió un prompt
  // estructurado, sin mostrarlo la conversión sería una caja negra.
  const [usedPrompt, setUsedPrompt] = useState<string | null>(null)
  const [wasAutoOptimized, setWasAutoOptimized] = useState(false)

  const isTooLong = prompt.length > MAX_PROMPT_LENGTH
  const isBusy = isGenerating || isOptimizing

  // Cuando el backend rechaza el body (ZodError), el mensaje genérico es
  // "Validation failed" y el detalle real vive en `issues` — mostrarlo evita
  // quedarse sin saber qué campo falló.
  function readError(err: unknown, fallback: string): string {
    const data = isAxiosError(err) ? err.response?.data : undefined
    const issueMessage = Array.isArray(data?.issues) ? data.issues[0]?.message : undefined
    return issueMessage ?? data?.message ?? fallback
  }

  async function handleOptimize() {
    const text = prompt.trim()
    if (!text || isOptimizing || isGenerating) return

    setIsOptimizing(true)
    setError(null)
    try {
      const { data } = await api.post<{ prompt: string; negativePrompt: string }>(
        '/admin/image-gen/optimize-prompt',
        { description: text },
      )
      setPrompt(data.prompt)
      setNegativePrompt(data.negativePrompt)
    } catch (err) {
      setError(readError(err, 'No se pudo optimizar el prompt.'))
    } finally {
      setIsOptimizing(false)
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const text = prompt.trim()
    if (!text || isGenerating) return

    setIsGenerating(true)
    setError(null)
    try {
      const parsedSeed = seed.trim() ? Number(seed.trim()) : undefined
      const { data } = await api.post<{
        image: string
        seed: number | null
        usedPrompt: string
        autoOptimized: boolean
      }>('/admin/image-gen', {
        prompt: text,
        negativePrompt: negativePrompt.trim() || undefined,
        aspectRatio,
        seed: Number.isFinite(parsedSeed) ? parsedSeed : undefined,
      })
      setImage(data.image)
      setLastSeed(data.seed)
      setUsedPrompt(data.usedPrompt)
      setWasAutoOptimized(data.autoOptimized)
    } catch (err) {
      setError(readError(err, 'No se pudo generar la imagen.'))
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Navbar />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-6">
        <Link to="/admin" className="text-xs font-semibold text-gray-400 hover:text-gray-600">
          ← Volver al dashboard
        </Link>
        <h1 className="mt-1 text-2xl font-extrabold text-brand-600">Generar imágenes</h1>
        <p className="mt-1 text-sm text-gray-500">
          Stable Image Ultra (AWS Bedrock) — útil para probar fotos de personajes IA antes de
          integrarlo al resto del sistema.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3 rounded-xl bg-white p-4 shadow-sm">
          <textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Describe la imagen que quieres generar..."
            rows={4}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />
          <p className={`-mt-2 text-right text-xs ${prompt.length > MAX_PROMPT_LENGTH ? 'text-red-500' : 'text-gray-400'}`}>
            {prompt.length} / {MAX_PROMPT_LENGTH}
          </p>

          {looksStructured(prompt) && (
            <div className="-mt-1 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Esto parece JSON. El modelo lee el prompt como texto literal, así que las llaves,
              comillas y nombres de campos entran en la descripción — y un <code>negative_prompt</code>{' '}
              escrito adentro se interpreta como algo <strong>a incluir</strong> en la imagen.
              Se convertirá <strong>automáticamente</strong> a lenguaje natural al generar; usa
              “Optimizar con IA” si quieres verlo y ajustarlo antes.
            </div>
          )}

          <textarea
            value={negativePrompt}
            onChange={(event) => setNegativePrompt(event.target.value)}
            placeholder="Negative prompt (opcional) — qué NO debe aparecer: cartoon, watermark, deformed hands..."
            rows={2}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-gray-600">
              Formato
              <select
                value={aspectRatio}
                onChange={(event) => setAspectRatio(event.target.value as (typeof ASPECT_RATIOS)[number])}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
              >
                {ASPECT_RATIOS.map((ratio) => (
                  <option key={ratio} value={ratio}>
                    {ratio}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-sm text-gray-600">
              Semilla
              <input
                value={seed}
                onChange={(event) => setSeed(event.target.value.replace(/\D/g, ''))}
                placeholder="aleatoria"
                inputMode="numeric"
                className="w-32 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={isBusy || !prompt.trim() || isTooLong}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {isGenerating ? 'Generando...' : 'Generar imagen'}
            </button>
            <button
              type="button"
              onClick={() => void handleOptimize()}
              disabled={isBusy || !prompt.trim()}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
            >
              {isOptimizing ? 'Optimizando...' : '✨ Optimizar con IA'}
            </button>
          </div>
        </form>

        {error && <p className="mt-2 text-sm text-red-500">{error}</p>}

        {image && (
          <div className="mt-4 rounded-xl bg-white p-4 shadow-sm">
            <img src={image} alt="Imagen generada" className="w-full rounded-lg" />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <a
                href={image}
                download="imagen-generada.png"
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Descargar
              </a>
              {lastSeed !== null && (
                <button
                  type="button"
                  onClick={() => setSeed(String(lastSeed))}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Reusar semilla {lastSeed}
                </button>
              )}
            </div>
            {usedPrompt && (
              <details className="mt-3 rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
                <summary className="cursor-pointer font-semibold">
                  {wasAutoOptimized
                    ? 'Tu prompt se convirtió automáticamente — ver el texto que recibió el modelo'
                    : 'Ver el prompt que recibió el modelo'}
                </summary>
                <p className="mt-2 whitespace-pre-wrap">{usedPrompt}</p>
                {wasAutoOptimized && (
                  <button
                    type="button"
                    onClick={() => setPrompt(usedPrompt)}
                    className="mt-2 rounded-lg border border-gray-300 bg-white px-3 py-1.5 font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    Usar este texto como mi prompt
                  </button>
                )}
              </details>
            )}
            {lastSeed !== null && (
              <p className="mt-2 text-xs text-gray-400">
                Ojo: probado contra el modelo, la semilla <strong>no</strong> hace la salida
                reproducible ni mantiene el mismo personaje entre fotos — el endpoint la acepta y la
                devuelve, pero cada generación sale distinta igual. Queda expuesta por si el
                comportamiento cambia.
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
