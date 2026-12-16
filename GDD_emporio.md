# GDD — Emporio

**Versión 1.1 · 2026-12-16 · Estado: APROBADO por Felipe. La v1.1 suma las siete reglas del Hito 1 (D26 a D32), aprobadas el 2026-12-16 con datos de simulación.**

Este documento prevalece sobre todo lo demás. Una vez aprobado, no se abren preguntas creativas nuevas sin autorización de Felipe.

> Todos los números de este documento son **valores iniciales de diseño**. No son resultados de pruebas. Se ajustan con simulaciones de partidas IA contra IA y se reemplazan por los medidos.
>
> Los nombres de época (bienes, edificios, avances, ciudades) son **provisionales**: se verifican contra fuentes antes de escribir los textos del juego.

---

## 1. Qué es

Un juego de estrategia y construcción por turnos simultáneos, ambientado en el Mediterráneo antiguo y centrado en el comercio y el desarrollo de un imperio. Toma de los juegos de construcción de imperios el mapa, los pobladores, los edificios y las eras; y de los juegos de mesa de comercio la escasez, el intercambio obligatorio y la carrera de puntos con varias fuentes.

**En una frase:** nadie produce todo, así que el que mejor comercia, construye y se financia llega primero a 10 de prestigio.

**El nombre:** *emporio* viene de *emporion*, el puerto de comercio de los griegos.

### Pilares
1. **Comerciar es obligatorio.** Ninguna posición inicial tiene los cinco bienes básicos.
2. **Toda decisión es un costo de oportunidad.** El poblador que hace de soldado no cosecha; la plata que paga piratas no abre rutas.
3. **Carrera visible, final incierto.** El prestigio se ve; los títulos se roban; hay un objetivo secreto.
4. **Profundidad antes que cantidad.** No entra ningún sistema que no genere decisiones interesantes.
5. **Se juega con una mano.** Todo tiene que poder hacerse en un celular en vertical.

---

## 2. Decisiones cerradas

### Dinámica

| # | Tema | Decisión |
|---|---|---|
| D1 | Ritmo | Turnos simultáneos: cada ronda es una estación |
| D2 | Rivales | Un jugador contra 3 imperios de IA. Online queda para después, con el diseño preparado |
| D3 | Guerra | Presión económica: escoltar, saquear, bloquear. Sin conquista ni eliminación |
| D4 | Duración | 30 a 45 minutos por partida |
| D5 | Azar | Clima por estación, con pronóstico imperfecto |
| D6 | Comercio | Mercado central de precios dinámicos + tratos directos entre imperios |
| D7 | Victoria | Cuatro vías: Constructor, Mercader, Financista y Protector |
| D8 | Freno al líder | Piratas y bandidos neutrales que cualquiera puede contratar |
| D9 | Acciones | Población asignable; hay que alimentarla para crecer |
| D10 | Bienes | 5 básicos + 3 elaborados que se destraban con las eras |
| D11 | Rutas | Automáticas, visibles en el mapa, asaltables y escoltables |
| D12 | Finanzas | Crédito simple: el templo presta con tasa creciente; la deuda impaga resta prestigio |
| D13 | Imperios | **Todos iguales** (contra la recomendación, ver nota) |
| D14 | Puntaje | Público, más un objetivo secreto por imperio |
| D15 | Plataforma | Web en TypeScript (criterio de Felipe: lo mejor disponible, sin atarse a lo usado antes) |

### Estética y UX

| # | Tema | Decisión |
|---|---|---|
| D16 | Ambientación | **Mediterráneo antiguo** (contra la recomendación, ver nota) |
| D17 | Mapa | Provincias de forma irregular, no hexágonos |
| D18 | Tono | Elegante y cálido |
| D19 | Estilo | Mapa en "fresco egeo" + interfaz en lenguaje de cerámica griega |
| D20 | Dispositivo | **Celular primero** (contra la recomendación, ver nota) |
| D21 | Orientación | Vertical |
| D22 | Estructura | El mapa es la base; los paneles suben desde abajo |
| D23 | Resolución | Animación breve que se puede saltear + tarjeta de resumen |
| D24 | Tutorial | Primera partida guiada |
| D25 | Nombre | Emporio |

### Ajustes del Hito 1 (aprobados con datos de simulación)

| # | Tema | Decisión | Dato que la respalda (1.000 partidas por tanda) |
|---|---|---|---|
| D26 | Grano | El grano rinde el doble que los demás bienes | Con rinde simple, 66,2% de los imperios nunca funda y 18,3% pasa hambre al final; con doble, 20,8% y 3,5% |
| D27 | Grano inicial | Todos arrancan con una suma de calidad de grano entre 2 y 4 | Victorias según grano inicial: de 2,4%–72,3% (desparejo) a 16,1%–32,3% |
| D28 | Colono | Fundar cuesta un colono de una ciudad con 3 o más pobladores | La primera fundación pasa de la ronda 1 a la 5; ciudades por imperio sin cambio (2,51) |
| D29 | Precio | Las órdenes se ejecutan al precio de apertura corrido la mitad del movimiento de la ronda | Comprar y revender pierde plata en todos los casos probados |
| D30 | Moneda | Todo en enteros, escala ×10 (el grano vale 30) | Con números chicos el redondeo llevaba el diferencial del 10% al 33% |
| D31 | Alcance | Se funda hasta a 2 regiones por tierra, o por mar entre costas cercanas con recargo | Regla con la que se simuló todo |
| D32 | Visibilidad | De los rivales se ve moneda, prestigio, ciudades y edificios; no el depósito ni las tareas | — |

**Nota a D13.** La recomendación era un rasgo por imperio. Al ser todos iguales, la identidad y la rejugabilidad salen del mapa generado, el clima, el objetivo secreto y la personalidad de cada IA. El balance es más simple y más justo, pero cada partida depende más de qué te tocó de vecino. El diseño no bloquea sumar rasgos más adelante.

**Nota a D16.** La recomendación eran las repúblicas mercantes medievales, por los bancos. En el Mediterráneo antiguo el crédito se adapta: presta el templo y hay préstamo marítimo. Consecuencia: la vía del Financista pide más cuidado al escribir los textos para que no suene anacrónica. A cambio, el juego es más marítimo, más luminoso y con una identidad visual muy marcada.

**Nota a D20.** La recomendación era PC primero. En celular se ven menos cosas a la vez. Consecuencias: el mapa necesita zoom y desplazamiento; cada panel muestra una sola cosa; el tamaño del mapa (40 a 50 regiones) queda **sujeto a una prueba de legibilidad con el dedo** y puede bajar. A cambio, se juega en cualquier lado.

---

## 3. Estructura de una partida

- **4 imperios** (1 humano + 3 IA) en un mapa generado al azar de unas 40 a 50 regiones (ver nota a D20).
- **Hasta 24 rondas** (6 años de 4 estaciones). Meta: 1 a 2 minutos por ronda.
- **3 eras:** Colonia → Ciudad → Emporio.
- **Final:** al cierre de la ronda en la que algún imperio llega a **10 de prestigio**, o al terminar la ronda 24. Gana el de más prestigio; desempata la moneda neta de deuda.

### La ronda
1. **Clima.** Se revela el clima de la estación y se actualiza el pronóstico de las dos siguientes.
2. **Planificación** (simultánea y oculta). Cada imperio:
   - asigna o reasigna pobladores,
   - ordena construcciones, mejoras y avance de era,
   - abre o cierra rutas,
   - carga órdenes de compra y venta en el mercado,
   - propone o responde tratos directos,
   - contrata piratas, mueve mercenarios, toma o devuelve crédito.
3. **Resolución**, siempre en este orden: producción → tratos → mercado → rutas → asaltos y bloqueos → obras → alimentación y crecimiento → intereses → prestigio y títulos.

La asignación de pobladores **persiste** de una ronda a la otra: solo tocás lo que querés cambiar.

---

## 4. Mapa y regiones

- Un mar interior con costas, islas y penínsulas. Las regiones son **provincias de forma irregular**.
- Cada región tiene un terreno, que define **un** bien básico, y una **calidad** de 1 a 3.
- Una ciudad trabaja su región y las adyacentes. Dos ciudades no comparten región.
- Las regiones costeras habilitan puerto. En los bordes del mapa hay **emporios neutrales** (puertos francos lejanos) que sirven como punta de ruta.
- Hay 3 o 4 **guaridas** neutrales: de piratas en el mar y de bandidos en tierra.
- **Posiciones iniciales:** cada imperio arranca en la costa, con un territorio de 5 o 6 regiones, abundancia de 2 de los 5 básicos y sin acceso a por lo menos 2 bienes. **Todos arrancan con grano parecido** (suma de calidad de sus regiones de grano entre 2 y 4): la diferencia entre imperios está en los otros cuatro bienes (D27). Las capitales están separadas y sus territorios no se tocan.

---

## 5. Bienes

| Básico | Para qué sirve |
|---|---|
| Grano | Alimenta a la población |
| Madera | Edificios, carros y naves |
| Piedra | Ciudades, murallas y la maravilla |
| Cobre | Bronce y estatuas. Es el bien estratégico |
| Lino | Púrpura |

| Elaborado | Receta | Taller | Para qué sirve |
|---|---|---|---|
| Bronce | cobre + madera | Fundición | Mejoras de región y de ciudad; mercenarios |
| Púrpura (telas teñidas) | 2 de lino | Tintorería | Bien de lujo: precio alto, requisito de Metrópoli |
| Estatuas | piedra + cobre | Taller de escultores | Bien de lujo: precio alto, requisito de la maravilla |

- **Cada ciudad admite un solo taller.** Esa es la especialización.
- **Depósito:** cada bien tiene un tope de almacenamiento (8 inicial; +4 por Almacén). Lo que sobra se pierde. Acumular no es gratis: obliga a vender.

---

## 6. Población

- Cada ciudad tiene pobladores. Tope según nivel: Colonia 3 · Ciudad 6 · Metrópoli 9.
- Cada poblador come **1 de grano por ronda**. El que no come no trabaja la ronda siguiente (no muere).
- **Crecer** cuesta grano (el doble de la población actual de esa ciudad).
- Un poblador puede estar en una de estas tareas:

| Tarea | Efecto |
|---|---|
| Trabajar una región | Produce la calidad de la región, modificada por el clima. **El grano rinde el doble** (D26). Cada región admite un solo poblador |
| Taller | Convierte la receta en 1 elaborado por ronda |
| Obra | Aporta 1 de trabajo a una construcción |
| Navegante o caravanero | Mantiene activa una ruta |
| Soldado | Mantiene una banda de mercenarios |

---

## 7. Ciudades, edificios y eras

**Niveles de ciudad:** Colonia → Ciudad → Metrópoli. Espacios para edificios: 2 / 4 / 6.

**Fundar una colonia (D28, D31).**
- Cuesta bienes, moneda y **un colono**: sale de una ciudad propia con 3 o más pobladores, que se queda con uno menos. La colonia nace con 1 poblador, trabajando su propia región.
- Alcance: hasta 2 regiones de distancia por tierra desde esa ciudad, o por mar entre dos costas cercanas pagando un recargo.
- La región tiene que estar libre. El territorio de la colonia es su región más las vecinas que nadie haya reclamado, y queda fijo.
- Si dos imperios quieren la misma región en la misma ronda, la prioridad se sortea.

| Era | Edificio | Efecto |
|---|---|---|
| I | Almacén | +4 de depósito por bien |
| I | Mercado | Habilita rutas desde la ciudad y sube el cupo de órdenes de mercado |
| I | Campamento | Habilita mercenarios |
| II | Taller (Fundición, Tintorería o Escultores) | Fabrica un elaborado |
| II | Puerto (solo costa) | Rutas marítimas, más largas y baratas |
| II | Muralla | La ciudad no puede ser bloqueada |
| III | Templo | Mejor tasa y mayor límite de crédito |
| III | Ágora | Elimina el diferencial de precio del mercado para esa ciudad |
| III | Maravilla | Una por imperio. Vale prestigio |

**Avance de era.** Cuesta bienes y exige requisitos (Era II: 2 ciudades fundadas y un Mercado; Era III: una Ciudad y 2 elaborados distintos en depósito). Al avanzar elegís **1 de 4 avances**; la tecnología es una herramienta, no da puntos.

- **Era II:** Arado (+1 en regiones de grano de calidad 1) · Calzadas (rutas terrestres más baratas) · Moneda acuñada (baja la tasa de crédito) · Forja (mercenarios más baratos).
- **Era III:** Astronomía (ves el pronóstico exacto de la próxima estación) · Préstamo marítimo (las rutas asaltadas rinden la mitad en vez de nada) · Maestros artesanos (el taller produce 2 por ronda) · Periplos (rutas a emporios neutrales sin límite de distancia).

---

## 8. Clima y pronóstico

- Cada estación tiene un clima que modifica el rinde de uno o dos bienes (por ejemplo, sequía: grano −1; veta rica: cobre +1; temporal: rutas marítimas rinden menos).
- El pronóstico muestra las **dos estaciones siguientes**: la próxima se cumple 7 de cada 10 veces; la segunda, 5 de cada 10.
- Sirve para especular: comprar antes de la sequía, vender antes de la buena cosecha, cubrirse con depósito.

---

## 9. Comercio

### Mercado central
- Cada bien tiene un precio. Moneda y precios son siempre enteros, en escala ×10: el grano vale 30 de base (D30).
- Todas las órdenes de la ronda se ejecutan al **precio de apertura corrido la mitad de lo que mueven las órdenes de todos en esa ronda** (D29): el que mueve el precio lo paga. Al ordenar se ve un precio estimado. Después el precio se mueve según el neto comprado o vendido entre todos, y además tiende a volver de a poco a su precio base.
- Hay un **diferencial** entre compra y venta (10% inicial). Por eso el trato directo conviene más que el mercado.
- **Cupo:** cada imperio opera una cantidad limitada de unidades por ronda (4 inicial; +2 por cada Mercado; tope 10). Nadie puede vaciar el mercado en una ronda.

### Tratos directos
- Bienes por bienes, bienes por moneda, o permiso de ruta a cambio de algo.
- La IA te hace como mucho una oferta por ronda y responde las tuyas al instante: acepta, rechaza o contraoferta.
- La IA decide según el precio de mercado, lo que le falta y la **confianza** que te tiene.

### Confianza
Un valor por cada par de imperios. Sube al cumplir tratos y sostener rutas; baja si bloqueás, si te descubren pagando piratas o si rompés una ruta. Es la diplomacia del juego: una herramienta, no una fuente de puntos.

### Qué se ve de los rivales (D32)
Se ve su moneda, su prestigio, sus ciudades (nivel, población, territorio) y sus edificios. No se ve su depósito ni a qué se dedica su gente: qué les sobra y qué les falta se deduce mirando su territorio.

---

## 10. Rutas comerciales

- Una ruta une dos puntas: ciudades propias, una ciudad ajena (con permiso de su dueño) o un emporio neutral. Puede ser marítima (entre puertos) o terrestre.
- **Abrirla** cuesta moneda y madera según el largo, y necesita un poblador que la atienda.
- **Rinde moneda cada ronda** según cuán complementarias son las puntas: vale más cuanto más distinto es lo que produce cada una, valuado a precios de mercado. El dueño cobra el rinde; la ciudad anfitriona cobra un peaje de un tercio. Por eso a los rivales les conviene aceptar rutas.
- Las naves y las caravanas se ven en el mapa.
- **Simplificación deliberada:** hay un solo mercado, no precios por ciudad. La ventaja comparativa se expresa en el rinde de la ruta.

---

## 11. Piratas, mercenarios y guerra económica

### Piratas y bandidos (el freno al líder)
- Cualquier imperio puede pagar a una guarida para que asalte una ruta: la ruta no rinde durante 2 rondas y el que pagó se queda con parte del botín. Los piratas asaltan rutas marítimas; los bandidos, terrestres.
- El precio de la guarida **sube cada vez que se la contrata** y baja con el tiempo.
- El encargo es secreto, pero hay 1 chance en 3 de que se sepa quién pagó. Si se sabe, cae la confianza de todos.

### Mercenarios
- Cada banda cuesta bronce y moneda, un sueldo por ronda y un poblador como soldado.
- Órdenes posibles:
  - **Escoltar** una ruta propia o ajena (por contrato, cobrando).
  - **Bloquear** una ruta o un puerto rival: rinde la mitad y vos cobrás la otra mitad como peaje. Es un acto abierto y baja la confianza.
  - **Pacificar** una guarida: la elimina del mapa.
- El combate es una comparación de fuerza, sin azar, con ventaja para el que defiende.
- **No se toman ciudades y nadie queda eliminado.**

---

## 12. Crédito

- El templo presta hasta un límite que crece con el tamaño del imperio.
- La **tasa por ronda** arranca en 5% y sube cuanto más cerca estás del límite, hasta 15%.
- Los intereses se cobran solos cada ronda. Si no alcanza la moneda, se suman a la deuda y baja la confianza.
- Al final, la deuda impaga **resta 1 de prestigio cada 150 monedas**.

---

## 13. Prestigio y victoria

Meta: **10 puntos.** Intención de diseño: ninguna vía alcanza sola (cada una da hasta unos 5 puntos); se gana combinando dos, o una vía más ciudades y el objetivo secreto. Se valida con simulación.

| Vía | Fuente | Puntos |
|---|---|---|
| **Constructor** | Cada Ciudad | 1 |
| | Cada Metrópoli | 2 (en lugar del 1) |
| | Maravilla | 3 |
| **Mercader** | Título *Gran Ruta*: la red de rutas que conecta más ciudades (mínimo 4) | 2, se puede robar |
| | Ruta activa con cada imperio rival | 1 por rival (máximo 3) |
| **Financista** | Título *Banquero*: más moneda neta de deuda (mínimo 300) | 2, se puede robar |
| | Monopolio: mayor productor de un elaborado (mínimo 3 por ronda) | 1 por bien (máximo 3) |
| **Protector** | Título *Protector*: mayor fuerza militar (mínimo 3 bandas) | 2, se puede robar |
| | Guarida pacificada | 1 por guarida |
| Común | Objetivo secreto cumplido | 2 |
| | Deuda impaga al final | −1 cada 150 monedas |

**Tensión buscada:** el Protector que pacifica guaridas gana puntos, pero le quita a todos el freno contra el líder. Los puntos del Mercader dependen de rutas que los rivales pueden asaltar o cerrar.

### Objetivos secretos
Mazo de unos 10. Cada imperio recibe 2 al empezar y se queda con 1. Ejemplos:
- Tener 3 ciudades con puerto.
- Terminar una ronda con 400 monedas y sin deuda.
- Sostener rutas con los 3 rivales durante 4 rondas seguidas.
- Ser el mayor productor de grano durante 5 rondas.
- Llegar a Era III sin haber contratado piratas nunca.

---

## 14. Inteligencia artificial

- Tres rivales, cada uno con una **personalidad** que lo inclina hacia una vía (constructor, mercader, financista, protector). Se sortean 3 de 4 por partida.
- Las reglas son las mismas para todos: en dificultad normal la IA no recibe bonos ni ve información oculta.
- Tres niveles de dificultad.
- La misma IA se usa para simular partidas y medir el balance.

---

## 15. Estética

### Dirección
- **El mapa: "fresco egeo".** Colores planos y luminosos, sin texturas pesadas. Mar azul profundo, tierras en ocre, arena y terracota, verde oliva para el monte. Ciudades blancas con techo rojo. Rutas como líneas de puntos claras.
- **La interfaz: cerámica griega.** Paneles y barras en negro con texto crema y acentos terracota; grecas como borde; íconos de silueta, como las figuras de un vaso.
- **Tono:** elegante y cálido. Serio sin ser árido. El mundo tiene vida en detalles chicos: naves que cruzan, humo en los talleres, olas.

### Paleta base (punto de partida, se valida contraste en pantalla)
| Uso | Color |
|---|---|
| Negro cerámica (interfaz) | `#17110C` |
| Terracota (acento, acción principal) | `#C9682F` |
| Crema (texto sobre negro, fondo de paneles) | `#F2E3BE` |
| Mar | `#2B6C8A` |
| Tierras | `#D9A45B` · `#E8C98A` · `#C7774A` |
| Techos y alertas | `#B5432E` |
| Monte | `#6E8B4E` |

- Los cuatro imperios se distinguen por **color y por emblema**, nunca solo por color.
- Tipografía, iconografía definitiva, animación y sonido se definen en el hito de arte, con propuestas a la vista.

---

## 16. Experiencia de uso (UX)

**Celular primero, en vertical, con una mano.** En PC se adapta la misma pantalla con más aire.

### Pantalla principal
De arriba hacia abajo:
1. **Barra de tiempo:** año y estación, clima actual y pronóstico de las dos siguientes.
2. **Carrera de prestigio:** los cuatro imperios y sus puntos, siempre a la vista.
3. **Mapa:** ocupa el centro. Se recorre con el dedo y admite zoom.
4. **Depósito:** los cinco básicos y la moneda en una línea (los elaborados aparecen al destrabarse).
5. **Terminar ronda:** el único botón principal de la pantalla.
6. **Cuatro secciones:** Mapa · Mercado · Tratos · Imperio.

### Reglas de interacción
- Los paneles **suben desde abajo** y dejan ver una franja del mapa. Nunca hay más de un panel abierto.
- Tocar una ciudad, una ruta o una guarida abre su ficha en el mismo panel inferior.
- Todo lo que se puede tocar tiene tamaño de dedo. Nada depende de pasar el cursor por encima.
- Cada orden cargada se puede deshacer hasta tocar "Terminar ronda".
- Cada panel muestra **una sola cosa**. Si no entra, se divide en pasos, no se achica la letra.
- Antes de cerrar la ronda, el botón avisa si quedó algo evidente sin hacer (pobladores ociosos, una oferta sin responder).

### Cierre de ronda
- Unos segundos de mapa vivo: llegan las naves, se ve el asalto, salta un precio. Se saltea con un toque.
- Después, una **tarjeta de resumen**: qué ganaste, qué perdiste, quién subió de prestigio y qué título cambió de manos.

### Primera partida guiada
- Es una partida real, más corta, con un consejero que habilita los sistemas de a uno: producir y alimentar → mercado → tratos → rutas → crédito → piratas y mercenarios.
- Se puede saltear desde el menú.

---

## 17. Plataforma y arquitectura

- **Web, en TypeScript.** Se juega desde un link, en celular y en PC, sin instalar nada. Se publica en itch.io; si hace falta, se empaqueta después como app.
- **Núcleo de reglas separado de la pantalla**, puro y determinista (azar con semilla). Eso permite:
  - correr miles de partidas IA contra IA sin pantalla para balancear con números medidos,
  - reproducir cualquier partida a partir de su semilla,
  - sumar online más adelante sin reescribir las reglas.
- Mapa dibujado en SVG (formas planas, nítido con cualquier zoom) e interfaz en HTML y CSS. Si la fluidez medida en celular no alcanza, el mapa pasa a un motor gráfico. Librerías y versiones: ver `PLAN_hitos.md`.
- **Por qué no Godot en este caso:** es un juego de turnos con mucha interfaz, pensado para celular y con mucha necesidad de simulación; en web se abre desde un link en el celular, y el equipo de agentes puede abrirlo, probarlo y medirlo solo. Lo que se resigna: editor visual y herramientas de partículas y audio ya resueltas.
- Rendimiento: se mide en un celular real, no se estima.

---

## 18. Alcance

**Entra en la primera versión:** una partida completa contra 3 IA, mapa generado, las cuatro vías, mercado, tratos, rutas, piratas, mercenarios, crédito, 3 eras, objetivos secretos, primera partida guiada, guardado.

**Queda afuera:** multijugador online, imperios con rasgos propios, participaciones en rutas ajenas, campaña, editor de mapas.

---

## 19. Pendiente

- Hito 5 (balance): el que arranca con menos grano todavía gana la mitad de veces que el que arranca con más (16,1% contra 32,3%). Volver a medir cuando los otros bienes tengan demanda.
- Hitos 2 y 3: uno de cada cinco imperios nunca funda y el 23% de las colonias nace con una sola región para trabajar. Revisar cantidad de regiones y regla de territorio de las colonias.
- Prueba de legibilidad del mapa en celular (define cuántas regiones entran).
- Hito de arte: tipografía, íconos, animación, sonido y música.
- Verificación histórica de los nombres de época.
