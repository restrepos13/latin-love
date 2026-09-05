import { useMemo } from 'react'

// El contenido legal se guarda como texto plano editable desde el panel de
// DEV (ver LegalDocumentsPage.tsx), no como HTML — evita cualquier riesgo de
// inyectar markup desde ahí. Esto lo interpreta en bloques separados por
// línea en blanco: el primer bloque (si no es un título numerado ni viñetas)
// es el encabezado, un bloque que empieza con "IMPORTANTE" es un aviso, un
// bloque de una sola línea con "N. " es un título de sección, un bloque
// donde todas las líneas empiezan con "•" es una lista, el resto son
// párrafos. Mismo formato que ya usan los borradores reales de Términos y
// Privacidad, así que no hace falta que quien edite sepa nada de markdown.
type LegalBlock =
  | { kind: 'header'; lines: string[] }
  | { kind: 'callout'; lines: string[] }
  | { kind: 'heading'; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'paragraph'; lines: string[] }

function parseLegalContent(content: string): LegalBlock[] {
  const rawBlocks = content
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)

  return rawBlocks.map((raw, index) => {
    const lines = raw
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    const isHeading = lines.length === 1 && /^\d+\.\s+/.test(lines[0])
    const isBullets = lines.length > 0 && lines.every((line) => line.startsWith('•'))
    const isCallout = /^importante:/i.test(lines[0] ?? '')

    if (index === 0 && !isHeading && !isBullets && !isCallout) return { kind: 'header', lines }
    if (isCallout) return { kind: 'callout', lines }
    if (isHeading) return { kind: 'heading', text: lines[0] }
    if (isBullets) return { kind: 'bullets', items: lines.map((line) => line.replace(/^•\s*/, '')) }
    return { kind: 'paragraph', lines }
  })
}

export function LegalContentView({ content }: { content: string }) {
  const blocks = useMemo(() => parseLegalContent(content), [content])

  return (
    <div className="flex flex-col gap-3">
      {blocks.map((block, index) => {
        switch (block.kind) {
          case 'header':
            return (
              <div key={index} className="mb-2 text-center">
                {block.lines.map((line, lineIndex) => (
                  <p
                    key={lineIndex}
                    className={
                      lineIndex === 0
                        ? 'text-xs font-bold tracking-widest text-brand-600 uppercase'
                        : lineIndex === 1
                          ? 'mt-1 text-lg font-bold text-gray-900'
                          : 'mt-0.5 text-xs text-gray-400'
                    }
                  >
                    {line}
                  </p>
                ))}
              </div>
            )
          case 'callout':
            return (
              <p key={index} className="rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
                {block.lines.join(' ')}
              </p>
            )
          case 'heading':
            return (
              <h3 key={index} className="mt-2 text-sm font-bold text-gray-900">
                {block.text}
              </h3>
            )
          case 'bullets':
            return (
              <ul key={index} className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-gray-600">
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>{item}</li>
                ))}
              </ul>
            )
          case 'paragraph':
            return (
              <div key={index} className="flex flex-col gap-2">
                {block.lines.map((line, lineIndex) => (
                  <p key={lineIndex} className="text-sm leading-relaxed text-gray-600">
                    {line}
                  </p>
                ))}
              </div>
            )
        }
      })}
    </div>
  )
}
