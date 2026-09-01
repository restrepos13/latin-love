# Imágenes del embudo público

Pon los archivos en esta misma carpeta con **exactamente estos nombres**. No hay
que tocar código: mientras un archivo no exista se muestra el degradado gris de
siempre, y en cuanto aparezca con el nombre correcto empieza a salir solo.

Formato: **JPG** (o WEBP con la misma extensión `.jpg` si prefieres, el
navegador lo detecta por contenido). Apunta a menos de ~300 KB por archivo;
estas imágenes viajan en el bundle del sitio y pesan en la primera carga.

---

## Hero de la portada — 1 archivo

**PNG con fondo transparente**, no JPG. Es el recorte de las dos personas de
espaldas con el celular, tal como en el diseño.

Importante: **solo las personas**. El círculo rosa, las banderas y la tarjeta de
Andrea los dibuja el código encima; si vienen incrustados en la imagen saldrían
duplicados.

| Archivo | Formato | Tamaño sugerido |
|---|---|---|
| `hero-pareja.png` | **PNG transparente** | ~1400 × 1400, las figuras apoyadas abajo |

Se muestra con `object-contain`, así que no se recorta: se ve entera y se ancla
al borde inferior.

## "Descubre un mundo" — ✅ puestas

La cuadrícula de cuatro fotos bajo el titular. La proporción **3:4 es exacta**:
el contenedor la fuerza, así que una foto con otra forma se recorta.

| Archivo | Proporción | Estado |
|---|---|---|
| `stories-1.webp` … `stories-4.webp` | **3:4 exacto** | ✅ puestas |

## "Cómo funciona" — 1 archivo (faltan)

Ya están puestas `perfil-mohamed.webp` y `perfil-andrea.webp`, recortadas del
propio hero, así que la misma cara aparece en la portada y en las tarjetas.
Solo falta Diana.

Son tarjetas de perfil simuladas que ilustran el flujo de la app. **La misma
persona aparece en varios pasos**, por eso son 3 archivos y no 5.

Ojo con el encuadre: una franja oscura con el nombre y la ciudad cubre el
**tercio inferior**, así que la cara debe quedar en la parte de arriba. El
código ya ancla el recorte al 30% de altura.

| Archivo | Quién es | Estado |
|---|---|---|
| `perfil-mohamed.webp` | Hombre, 28, El Cairo | ✅ puesta |
| `perfil-andrea.webp` | Mujer, San José de Costa Rica | ✅ puesta |
| `perfil-diana.webp` | Mujer latina | ⬜ falta |

## Avatares del chat — ✅ puestos

Redondos y pequeños (32–44 px en pantalla), usados en la conversación de
ejemplo de la portada. Deben ser **primeros planos**: a ese tamaño un plano
abierto no se distingue.

Coherencia: `avatar-el.jpg` debería ser la misma persona que
`perfil-mohamed.jpg`, y `avatar-ella.jpg` la misma que `perfil-andrea.jpg`.

| Archivo | Estado |
|---|---|
| `avatar-el.webp` | ✅ recortado del hero |
| `avatar-ella.webp` | ✅ recortado del hero |

## Registro — ✅ puestas

El panel del lado derecho de la pantalla de registro es un carrusel que rota
sola entre las 4 imágenes cada 5 segundos, con fundido. Solo se ve en
pantallas grandes (a partir de 1024 px de ancho); en móvil no aparece. Dos de
las cuatro ya traen las burbujas de chat incrustadas en la propia foto (por
eso ya no hay burbujas puestas por código encima, como antes).

| Archivo | Estado |
|---|---|
| `registro-1.webp` … `registro-4.webp` | ✅ puestas |

---

**Falta 1 archivo:** `perfil-diana`.

Pásamelos en el formato que sea (JPG, PNG, lo que tengas) y yo los convierto a
WEBP y los dejo con el nombre correcto — el WEBP con transparencia pesó un 89%
menos que el PNG original del hero, y eso se nota en la primera carga.

Nota: estas son imágenes de marketing y viajan con el sitio; no tienen nada que
ver con S3, que es para las fotos que suben los usuarios.
