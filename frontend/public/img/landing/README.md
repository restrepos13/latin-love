# Imágenes del embudo público

Pon los archivos en esta misma carpeta con **exactamente estos nombres**. No hay
que tocar código: mientras un archivo no exista se muestra el degradado gris de
siempre, y en cuanto aparezca con el nombre correcto empieza a salir solo.

Formato: **JPG** (o WEBP con la misma extensión `.jpg` si prefieres, el
navegador lo detecta por contenido). Apunta a menos de ~300 KB por archivo;
estas imágenes viajan en el bundle del sitio y pesan en la primera carga.

---

## Hero de la portada — 2 archivos

Son las dos tarjetas verticales del encabezado. La de la derecha se ve entera;
la izquierda queda un poco más baja.

| Archivo | Proporción | Tamaño sugerido |
|---|---|---|
| `hero-1.jpg` | vertical ~2:3 | 800 × 1200 |
| `hero-2.jpg` | vertical ~2:3 | 800 × 1200 |

## "Descubre un mundo" — 4 archivos

La cuadrícula de cuatro fotos bajo el titular. La proporción **3:4 es exacta**:
el contenedor la fuerza, así que una foto con otra forma se recorta.

| Archivo | Proporción | Tamaño sugerido |
|---|---|---|
| `stories-1.jpg` … `stories-4.jpg` | **3:4 exacto** | 600 × 800 |

## "Cómo funciona" — 3 archivos

Son tarjetas de perfil simuladas que ilustran el flujo de la app. **La misma
persona aparece en varios pasos**, por eso son 3 archivos y no 5.

Ojo con el encuadre: una franja oscura con el nombre y la ciudad cubre el
**tercio inferior**, así que la cara debe quedar en la parte de arriba. El
código ya ancla el recorte al 30% de altura.

| Archivo | Quién es | Proporción |
|---|---|---|
| `perfil-mohamed.jpg` | Hombre, 28, El Cairo | vertical ~3:4 |
| `perfil-andrea.jpg` | Mujer, San José de Costa Rica | vertical ~3:4 |
| `perfil-diana.jpg` | Mujer latina | vertical ~3:4 |

## Avatares del chat — 2 archivos

Redondos y pequeños (32–44 px en pantalla), usados en las conversaciones de
ejemplo de la portada y del registro. Deben ser **primeros planos**: a ese
tamaño un plano abierto no se distingue.

Coherencia: `avatar-el.jpg` debería ser la misma persona que
`perfil-mohamed.jpg`, y `avatar-ella.jpg` la misma que `perfil-andrea.jpg`.

| Archivo | Proporción | Tamaño sugerido |
|---|---|---|
| `avatar-el.jpg` | **cuadrado** | 300 × 300 |
| `avatar-ella.jpg` | **cuadrado** | 300 × 300 |

## Registro — 2 archivos

Las dos franjas verticales del panel lateral. Solo se ven en pantallas grandes
(a partir de 1024 px de ancho); en móvil no aparecen.

| Archivo | Proporción | Tamaño sugerido |
|---|---|---|
| `registro-1.jpg` | muy vertical ~1:2 | 700 × 1400 |
| `registro-2.jpg` | muy vertical ~1:2 | 700 × 1400 |

---

**Total: 13 archivos.**

Nota: estas son imágenes de marketing y viajan con el sitio; no tienen nada que
ver con S3, que es para las fotos que suben los usuarios.
