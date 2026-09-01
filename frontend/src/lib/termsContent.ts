// Términos y Condiciones — texto entregado por el usuario para reemplazar el
// borrador anterior.

export interface TermsSection {
  heading: string
  /** Párrafo de apertura, antes de la lista (si la hay). */
  body?: string
  /** Puntos en lista — se renderizan como viñetas. */
  items?: string[]
  /** Párrafo de cierre, después de la lista (si la hay). */
  note?: string
}

export const TERMS_LAST_UPDATED = '1 de septiembre de 2026'

// Nombre legal del Operador (razón social) — reemplaza aquí cuando lo tengas
// y desaparece de todas las secciones de golpe.
const companyLegalName = 'BBAPP'
const appName = 'Latin-love.com'

export const TERMS_SECTIONS: TermsSection[] = [
  {
    heading: '1. Aceptación de los términos',
    body: `Los presentes Términos y Condiciones de Uso (en adelante, los "Términos") regulan el acceso, navegación, registro y utilización de la plataforma digital denominada ${appName} (en adelante, la "Plataforma"), operada por ${companyLegalName} (en adelante, el "Operador"). El acceso, registro o utilización de la Plataforma implica la aceptación plena, expresa e irrevocable de los presentes Términos, así como de las políticas complementarias que formen parte integrante del servicio. Si el Usuario no acepta la totalidad de los presentes Términos, deberá abstenerse de utilizar la Plataforma.`,
  },
  {
    heading: '2. Definiciones',
    body: 'Para efectos de interpretación de los presentes Términos, se entenderá por:',
    items: [
      'Plataforma: entorno digital accesible mediante aplicación móvil, sitio web o cualquier otro medio habilitado por el Operador.',
      'Usuario: persona natural que accede, navega, se registra o utiliza la Plataforma.',
      'Perfil Virtual: entidad digital configurada dentro de la Plataforma con características, atributos, historial, preferencias, comportamientos y elementos narrativos propios.',
      'Contenido: cualquier información, texto, imagen, audio, video, mensaje, elemento gráfico, interacción, dato o material disponible dentro de la Plataforma.',
      'Servicio: conjunto de funcionalidades ofrecidas por el Operador.',
    ],
  },
  {
    heading: '3. Naturaleza del servicio',
    body: `La Plataforma constituye una experiencia digital interactiva de carácter recreativo, narrativo y social. Los perfiles, personajes, historias, preferencias, comportamientos, interacciones, diálogos, recuerdos, eventos y demás elementos presentes dentro de la Plataforma forman parte de una experiencia virtual diseñada para fines de entretenimiento. Los perfiles virtuales disponibles dentro de la Plataforma pueden generar contenido, mantener conversaciones, desarrollar contextos narrativos persistentes, almacenar información relevante para la continuidad de la experiencia y participar en sistemas dinámicos de interacción. El Usuario reconoce que las interacciones mantenidas dentro de la Plataforma ocurren exclusivamente dentro del entorno digital proporcionado por el Operador y no constituyen relaciones personales, profesionales, comerciales o contractuales fuera del mismo.`,
  },
  {
    heading: '4. Finalidad del servicio',
    body: 'La Plataforma tiene como finalidad ofrecer experiencias interactivas, narrativas y sociales dentro de un entorno digital controlado. Ningún contenido disponible en la Plataforma deberá interpretarse como:',
    items: [
      'Asesoría legal.',
      'Asesoría médica.',
      'Asesoría psicológica.',
      'Asesoría psiquiátrica.',
      'Asesoría financiera.',
      'Asesoría tributaria.',
      'Asesoría profesional especializada.',
      'Diagnóstico de cualquier naturaleza.',
    ],
    note: 'El Usuario asume plena responsabilidad por cualquier decisión adoptada a partir de información obtenida mediante la Plataforma.',
  },
  {
    heading: '5. Registro y cuenta de usuario',
    body: 'Para acceder a determinadas funcionalidades, el Usuario podrá requerir la creación de una cuenta. El Usuario declara y garantiza que:',
    items: [
      'La información suministrada es veraz.',
      'Posee capacidad legal suficiente para aceptar estos Términos.',
      'Mantendrá actualizados sus datos de registro.',
      'Utilizará la Plataforma únicamente para fines lícitos.',
    ],
    note: 'El Usuario será responsable de toda actividad realizada desde su cuenta.',
  },
  {
    heading: '6. Licencia limitada de uso',
    body: 'El Operador concede al Usuario una licencia limitada, revocable, no exclusiva, intransferible y no sublicenciable para acceder y utilizar la Plataforma conforme a los presentes Términos. Ninguna disposición de estos Términos podrá interpretarse como una transferencia de propiedad intelectual.',
  },
  {
    heading: '7. Restricciones de uso',
    body: 'Queda estrictamente prohibido:',
    items: [
      'Descompilar, desensamblar o realizar ingeniería inversa.',
      'Extraer bases de datos.',
      'Realizar scraping automatizado.',
      'Reproducir masivamente contenido.',
      'Explotar comercialmente el Servicio sin autorización.',
      'Utilizar bots externos.',
      'Interferir con el funcionamiento de la Plataforma.',
      'Vulnerar mecanismos de seguridad.',
      'Intentar obtener acceso no autorizado a sistemas internos.',
    ],
  },
  {
    heading: '8. Contenido generado dinámicamente',
    body: 'La Plataforma puede mostrar contenido generado, adaptado o modificado dinámicamente durante la experiencia del Usuario. Debido a la naturaleza probabilística y evolutiva de determinados sistemas tecnológicos utilizados por la Plataforma, el Operador no garantiza que la totalidad del contenido generado sea:',
    items: ['Exacto.', 'Completo.', 'Actualizado.', 'Libre de errores.', 'Adecuado para todos los contextos.'],
    note: 'El Usuario acepta que determinadas respuestas, narrativas, opiniones o referencias puedan contener imprecisiones, inconsistencias o interpretaciones no previstas.',
  },
  {
    heading: '9. Memoria, continuidad y personalización',
    body: 'Con el fin de proporcionar continuidad a la experiencia de uso, la Plataforma podrá almacenar, procesar y reutilizar determinados datos relacionados con las interacciones realizadas por el Usuario. Dicha información podrá utilizarse para:',
    items: [
      'Mantener coherencia narrativa.',
      'Personalizar experiencias.',
      'Generar continuidad conversacional.',
      'Adaptar perfiles virtuales.',
      'Mejorar la calidad del Servicio.',
    ],
    note: 'La existencia de mecanismos de continuidad no implica exactitud absoluta ni conservación indefinida de información.',
  },
  {
    heading: '10. Propiedad intelectual',
    body: 'Todos los derechos sobre:',
    items: [
      'Software.',
      'Algoritmos.',
      'Interfaces.',
      'Diseños.',
      'Personajes.',
      'Perfiles virtuales.',
      'Sistemas narrativos.',
      'Bases de datos.',
      'Textos.',
      'Gráficos.',
      'Marcas.',
      'Logotipos.',
      'Documentación técnica.',
    ],
    note: 'Pertenecen al Operador o a sus respectivos titulares. Ningún elemento podrá ser reproducido, distribuido, modificado o explotado sin autorización previa y escrita.',
  },
  {
    heading: '11. Disponibilidad del servicio',
    body: 'El Operador no garantiza disponibilidad permanente, continua o ininterrumpida de la Plataforma. Podrán realizarse:',
    items: ['Mantenimientos.', 'Actualizaciones.', 'Migraciones.', 'Mejoras.', 'Modificaciones técnicas.', 'Suspensiones temporales.'],
    note: 'Sin obligación de previo aviso cuando resulte razonablemente necesario.',
  },
  {
    heading: '12. Limitación de responsabilidad',
    body: 'En la máxima medida permitida por la legislación aplicable, el Operador no será responsable por:',
    items: [
      'Pérdidas económicas.',
      'Lucro cesante.',
      'Pérdida de datos.',
      'Interrupciones del servicio.',
      'Daños indirectos.',
      'Daños incidentales.',
      'Daños consecuenciales.',
      'Expectativas no cumplidas derivadas del uso de la Plataforma.',
    ],
    note: 'El Servicio se proporciona bajo la modalidad "tal cual" y "según disponibilidad".',
  },
  {
    heading: '13. Suspensión y terminación',
    body: 'El Operador podrá suspender, restringir o cancelar cuentas cuando:',
    items: [
      'Exista incumplimiento de estos Términos.',
      'Se detecte actividad fraudulenta.',
      'Exista riesgo para la seguridad de la Plataforma.',
      'Se incumplan obligaciones legales.',
      'Resulte necesario para proteger a otros usuarios o al propio Servicio.',
    ],
  },
  {
    heading: '14. Modificaciones',
    body: 'El Operador podrá modificar los presentes Términos en cualquier momento. Las modificaciones entrarán en vigor desde su publicación o desde la fecha expresamente indicada. El uso continuado de la Plataforma implicará la aceptación de las modificaciones realizadas.',
  },
  {
    heading: '15. Legislación aplicable y jurisdicción',
    body: 'Los presentes Términos se regirán e interpretarán de conformidad con la legislación aplicable en la jurisdicción donde se encuentre constituido el Operador. Toda controversia derivada de la interpretación, ejecución o terminación de estos Términos será sometida a los tribunales competentes de dicha jurisdicción.',
  },
  {
    heading: '16. Contacto',
    body: 'Para cualquier consulta relacionada con estos Términos, el Usuario podrá comunicarse con el Operador mediante los canales oficiales publicados en la Plataforma.',
  },
]
