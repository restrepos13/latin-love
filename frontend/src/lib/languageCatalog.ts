export interface CatalogLanguage {
  /** Nombre en su propio idioma, como se muestra en la lista. */
  nativeName: string
  code: string
  spanishName: string
}

// Catálogo de VITRINA de la pantalla "Idioma y traducción": enseña hacia dónde
// va la experiencia, no lo que la app ya sabe hacer.
//
// Los idiomas que de verdad traducen son solo los de ../lib/languages.ts (6 hoy).
// Esta lista NO se debe mezclar con esa ni mandar al backend: `languageCodeSchema`
// valida contra el catálogo real y responde 400 ante cualquier otro código, así
// que elegir uno de acá no guardaría nada — y si llegara a guardarse, la traducción
// tampoco sabría traducir a ese idioma. La pantalla los muestra en gris y
// responde "Próximamente" al hacer clic.
//
// Orden y nombres nativos tomados tal cual del diseño.
export const LANGUAGE_CATALOG: CatalogLanguage[] = [
  { nativeName: 'Español', code: 'es', spanishName: 'Español' },
  { nativeName: 'English', code: 'en', spanishName: 'Inglés' },
  { nativeName: 'Português', code: 'pt', spanishName: 'Portugués' },
  { nativeName: 'Français', code: 'fr', spanishName: 'Francés' },
  { nativeName: 'Italiano', code: 'it', spanishName: 'Italiano' },
  { nativeName: 'Deutsch', code: 'de', spanishName: 'Alemán' },
  { nativeName: 'Nederlands', code: 'nl', spanishName: 'Neerlandés' },
  { nativeName: 'Català', code: 'ca', spanishName: 'Catalán' },
  { nativeName: 'Galego', code: 'gl', spanishName: 'Gallego' },
  { nativeName: 'Euskara', code: 'eu', spanishName: 'Euskera' },
  { nativeName: 'Română', code: 'ro', spanishName: 'Rumano' },
  { nativeName: 'Polski', code: 'pl', spanishName: 'Polaco' },
  { nativeName: 'Čeština', code: 'cs', spanishName: 'Checo' },
  { nativeName: 'Slovenčina', code: 'sk', spanishName: 'Eslovaco' },
  { nativeName: 'Magyar', code: 'hu', spanishName: 'Húngaro' },
  { nativeName: 'Hrvatski', code: 'hr', spanishName: 'Croata' },
  { nativeName: 'Српски', code: 'sr', spanishName: 'Serbio' },
  { nativeName: 'Bosanski', code: 'bs', spanishName: 'Bosnio' },
  { nativeName: 'Slovenščina', code: 'sl', spanishName: 'Esloveno' },
  { nativeName: 'Български', code: 'bg', spanishName: 'Búlgaro' },
  { nativeName: 'Македонски', code: 'mk', spanishName: 'Macedonio' },
  { nativeName: 'Русский', code: 'ru', spanishName: 'Ruso' },
  { nativeName: 'Українська', code: 'uk', spanishName: 'Ucraniano' },
  { nativeName: 'Беларуская', code: 'be', spanishName: 'Bielorruso' },
  { nativeName: 'Lietuvių', code: 'lt', spanishName: 'Lituano' },
  { nativeName: 'Latviešu', code: 'lv', spanishName: 'Letón' },
  { nativeName: 'Eesti', code: 'et', spanishName: 'Estonio' },
  { nativeName: 'Suomi', code: 'fi', spanishName: 'Finés' },
  { nativeName: 'Svenska', code: 'sv', spanishName: 'Sueco' },
  { nativeName: 'Norsk', code: 'no', spanishName: 'Noruego' },
  { nativeName: 'Dansk', code: 'da', spanishName: 'Danés' },
  { nativeName: 'Íslenska', code: 'is', spanishName: 'Islandés' },
  { nativeName: 'Gaeilge', code: 'ga', spanishName: 'Irlandés' },
  { nativeName: 'Gàidhlig', code: 'gd', spanishName: 'Gaélico escocés' },
  { nativeName: 'Cymraeg', code: 'cy', spanishName: 'Galés' },
  { nativeName: 'Ελληνικά', code: 'el', spanishName: 'Griego' },
  { nativeName: 'Shqip', code: 'sq', spanishName: 'Albanés' },
  { nativeName: 'ქართული', code: 'ka', spanishName: 'Georgiano' },
  { nativeName: 'Türkçe', code: 'tr', spanishName: 'Turco' },
  { nativeName: 'Azərbaycan dili', code: 'az', spanishName: 'Azerbaiyano' },
  { nativeName: 'فارسی', code: 'fa', spanishName: 'Persa' },
  { nativeName: 'دری', code: 'prs', spanishName: 'Dari' },
  { nativeName: 'پښتو', code: 'ps', spanishName: 'Pastún' },
  { nativeName: 'کوردیی ناوەندی', code: 'ckb', spanishName: 'Kurdo (Sorani)' },
  { nativeName: 'العربية', code: 'ar', spanishName: 'Árabe' },
  { nativeName: 'مصرى', code: 'arz', spanishName: 'Árabe egipcio' },
  { nativeName: 'עברית', code: 'he', spanishName: 'Hebreo' },
  { nativeName: 'हिन्दी', code: 'hi', spanishName: 'Hindi' },
  { nativeName: 'বাংলা', code: 'bn', spanishName: 'Bengalí' },
  { nativeName: 'اردو', code: 'ur', spanishName: 'Urdu' },
  { nativeName: 'ગુજરાતી', code: 'gu', spanishName: 'Guyaratí' },
  { nativeName: 'मराठी', code: 'mr', spanishName: 'Maratí' },
  { nativeName: 'தமிழ்', code: 'ta', spanishName: 'Tamil' },
  { nativeName: 'తెలుగు', code: 'te', spanishName: 'Telugu' },
  { nativeName: 'ಕನ್ನಡ', code: 'kn', spanishName: 'Canarés' },
  { nativeName: 'മലയാളം', code: 'ml', spanishName: 'Malayalam' },
  { nativeName: 'नेपाली', code: 'ne', spanishName: 'Nepalí' },
  { nativeName: 'ไทย', code: 'th', spanishName: 'Tailandés' },
  { nativeName: 'Tiếng Việt', code: 'vi', spanishName: 'Vietnamita' },
  { nativeName: 'Bahasa Indonesia', code: 'id', spanishName: 'Indonesio' },
  { nativeName: 'Bahasa Melayu', code: 'ms', spanishName: 'Malayo' },
  { nativeName: 'Filipino', code: 'fil', spanishName: 'Filipino' },
  { nativeName: 'ខ្មែរ', code: 'km', spanishName: 'Jemer' },
  { nativeName: 'ລາວ', code: 'lo', spanishName: 'Lao' },
  { nativeName: '中文 / 普通话', code: 'zh', spanishName: 'Chino mandarín' },
  { nativeName: '粵語', code: 'yue', spanishName: 'Cantonés' },
  { nativeName: '日本語', code: 'ja', spanishName: 'Japonés' },
  { nativeName: '한국어', code: 'ko', spanishName: 'Coreano' },
  { nativeName: 'Монгол', code: 'mn', spanishName: 'Mongol' },
  { nativeName: 'Қазақша', code: 'kk', spanishName: 'Kazajo' },
  { nativeName: 'O\'zbekcha', code: 'uz', spanishName: 'Uzbeko' },
  { nativeName: 'Kiswahili', code: 'sw', spanishName: 'Suajili' },
  { nativeName: 'Afrikaans', code: 'af', spanishName: 'Afrikáans' },
  { nativeName: 'Soomaali', code: 'so', spanishName: 'Somalí' },
  { nativeName: 'Yorùbá', code: 'yo', spanishName: 'Yoruba' },
  { nativeName: 'isiZulu', code: 'zu', spanishName: 'Zulú' },
]
