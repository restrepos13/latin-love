/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string
  // Sin configurar hasta que exista un Pixel real en Meta Business Manager —
  // ver src/lib/metaPixel.ts, que no hace nada mientras esto esté vacío.
  readonly VITE_META_PIXEL_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
