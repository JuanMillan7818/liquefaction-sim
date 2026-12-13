# Pruebas visuales del simulador

Comprueban que lo que se ve coincide con lo que calcula el motor. Valores obtenidos del simulador con WebGPU, a 1440×900.

**Antes de cada prueba:** en Escenario elige **Inspirado en Niigata 1964** y en la vista elige **Realista**. Ese escenario es la referencia: Mw 7.5, 30 km, arena, saturación 100%, (N₁)₆₀ 8, finos 5%, capa 10 m, costra 0.5 m, freático 1 m. En Edificio deja: caída calculada, 6 pisos, 8 m, superficial, sismorresistente. Cambiar de escenario no cambia el edificio.

**Cómo mover el tiempo:** arrastra la línea de tiempo inferior hasta que el reloj de la derecha marque el valor indicado. No hace falta exactitud.

**Cómo leer "Asentamiento":** `actual / final`. Durante el sismo debe marcar 0: el modelo asienta el suelo cuando el agua drena, no antes.

**Falla** cualquier diferencia en números o en el comportamiento descrito. Los colores son aproximados y varían con la pantalla.

## P1. Secuencia completa

| Momento | En la escena | En los paneles |
| --- | --- | --- |
| Reloj 0 s | Arena beige, edificio recto, sin volcanes, sin movimiento | 0.19 g · FS 0.44 · muy alta (LPI 34) · 0 / 40 cm |
| Pulsa **Iniciar sismo** | Bloque y edificio oscilan de lado a lado | Curva de `ru` sube; cursor naranja avanza |
| Hacia 5 s | Capa de 1 a 10.5 m se vuelve gris azulada; los granos vibran; salen volcanes con chorros; el edificio empieza a girar hacia la derecha | Mensaje "Licuefacción…"; `ru` = 1 |
| Hacia 24 s | Termina la oscilación; edificio ya volcado (desde unos 13 s); volcanes activos | Sigue 0 / 40 cm |
| Fin, 10.2 h | Arena vuelve a beige, suelo unos 4 m más bajo por la exageración ×10, edificio tumbado, sin volcanes | 40 / 40 cm · mensaje "Presión disipada…" |

Tarda unos 40 s a velocidad 1x. Las capas de 10 m hacia abajo no deben cambiar de color.

## P2. Retroceder

1. Lleva el tiempo al final (10.2 h).
2. Vuelve a unos 10 s.

**Esperado:** edificio a medio volcar (unos 27°), suelo a su altura inicial, capa gris azulada, volcanes activos, 0 / 40 cm. A 0 s vuelve a estar recto.

## P3. Saturación de agua

Mueve **Saturación de agua**. Mira el color a 0 s y el resto con el tiempo a mitad de la línea y al final.

| Saturación | FS mín. | Severidad | Final | Escena durante el sismo | Mensaje al final |
| --- | --- | --- | --- | --- | --- |
| 100% | 0.44 | muy alta (34) | 40 cm | Licuefacción hacia 5 s, volcanes | "Presión disipada…" |
| 90% | 0.72 | alta (14) | 38 cm | Licuefacción más tardía, hacia 9 s, volcanes | "Presión disipada…" |
| 70% | 1.24 | nula (0) | 2 cm | Sin volcanes; tinte azul leve, `ru` máx. 0.43 | "El sismo no generó presión suficiente…" |
| 55% | 1.61 | nula (0) | 0 cm | Sin volcanes, sin cambio de color visible, `ru` máx. 0.24 | "El sismo no generó presión suficiente…" |
| 45% | no licuable | nula (0) | 0 cm | Solo oscila; curva `ru` plana en 0 | "Con tan poca agua…" |

**También debe ocurrir:**
- A menos saturación, la capa bajo el freático se ve más clara a 0 s.
- La costra y la base no cambian de color.
- Con 90%, **Ver ecuaciones y valores** muestra "CRR incluye ×1.65".
- Entre 55% y 45% hay un salto brusco de `ru` 0.24 a 0: es el corte del modelo en 50%, no un error.

## P4. Suelo limoso

Pulsa **Limoso**.

**Esperado:**
- Capa gris verdosa a 0 s; desaparece el control **Finos**.
- 0.19 g · FS 0.71 · alta (14) · 0 / 26 cm.
- Licuefacción hacia 8 s, con volcanes.
- Final a 12.0 h con **21 / 26 cm**, sin llegar al total, y mensaje "Después del sismo…": sigue drenando. `ru` baja de 0.5 hacia 3.2 h; en arena, hacia 26 min.
- Comparado con P1, la bajada de la curva `ru` llega mucho más tarde.

## P5. Suelo arcilloso

Pulsa **Arcilloso**.

**Esperado:**
- Capa rojiza a 0 s; desaparecen **Compacidad** y **Finos**.
- FS "no licuable" · nula (0) · 0 / 0 cm.
- Solo oscila: sin cambio de color, sin volcanes, edificio recto al final.
- Mensaje "La arcilla plástica no se licúa…" desde que empieza el sismo.
- La línea de tiempo acaba a los 26 s: no hay presión que disipar.

**Caso extremo:** pon además Magnitud 8.5 y Distancia 1 km. Aceleración 1.62 g y oscilación mucho mayor, pero mismo resultado, con final a 45 s.

## P6. Nivel freático profundo

Pon **Nivel freático** en 8 m.

**Esperado:**
- Línea azul "Freático" baja a 8 m.
- Arena beige clara hasta 8 m y más oscura debajo a 0 s.
- 0.19 g · FS 0.75 · baja (3) · 0 / 11 cm.
- Durante el sismo solo cambia de color la franja de 8 a 10.5 m; la arena sobre ella sigue beige.
- Solo 1 o 2 volcanes pequeños.
- Final a 1.6 h.

## P7. Costra de arcilla que atrapa presión

Pon **Costra superior de arcilla** en 3 m. El freático sigue en 1 m, dentro de la costra.

**Esperado:**
- FS 0.44 · muy alta (33) · final previsto 42 cm.
- Línea de tiempo acaba a 12.0 h con **20 / 42 cm**.
- Curva `ru` no baja: sigue en 1 al final.
- Gráfica "ru por profundidad" con máximo justo bajo la costra, a unos 3 m, y disminuyendo hacia abajo.
- Al final, la parte alta de la arena sigue azulada y la baja ya es beige. Volcanes aún activos.

## P8. Suelo denso

Pon **Compacidad** en 32, o elige el escenario **Control: arena densa**.

**Esperado:** FS "no licuable" · nula (0) · 0 / 0 cm. Solo oscila. Mensaje "Suelo muy denso o sobre el nivel freático…". Capa beige sin cambios.

## P9. Sismo lejano y débil

Pon **Magnitud** 5 y **Distancia** 200 km.

**Esperado:** 0.00 g · FS 92.23 · nula (0) · 0 / 0 cm. Prácticamente sin oscilación visible. Final a 9 s. Mensaje "El sismo no generó presión suficiente…".

## P10. Vistas

Lleva el tiempo a unos 13 s.

| Vista | Costra y superficie | Capa principal | Base (desde 10.5 m) |
| --- | --- | --- | --- |
| Realista | Verde y marrón | Gris azulada | Marrón grisácea |
| Presión | Azul | Roja, con borde amarillo en la transición | Azul |
| Seguridad | Azul | Naranja (FS < 1) | Azul |

Cambiar de vista no altera números, tiempo ni posición de la escena.

## P11. Cambiar un control reinicia

1. Lleva el tiempo a la mitad.
2. Pon **Magnitud** en 7.

**Esperado:** reloj en 0 s, reproducción detenida, Escenario "Personalizado", 0.14 g · FS 0.71 · alta · 0 / 38 cm.

## P12. Escenarios

| Escenario | Aceleración | FS mín. | Severidad | Final |
| --- | --- | --- | --- | --- |
| Niigata 1964 | 0.19 g | 0.44 | muy alta (34) | 40 cm |
| Christchurch 2011 | 0.29 g | 0.73 | alta (10) | 21 cm |
| Colombia 2026 | 0.43 g | 0.33 | muy alta (31) | 22 cm |
| Kobe 1995 | 0.27 g | 0.53 | muy alta (26) | 39 cm |
| Control: arena densa | 0.19 g | no licuable | nula (0) | 0 cm |

Kobe no tiene costra: la arena debe llegar a la superficie, bajo la franja de césped.

## P13. Caída del edificio

Cada fila parte del edificio de referencia y cambia solo lo indicado. Mira el resultado al final de la línea de tiempo.

| Escenario | Cambio | Resultado | Escena |
| --- | --- | --- | --- |
| Niigata 1964 | ninguno | vuelco, 90° | Gira entero y queda tumbado a la derecha |
| Niigata 1964 | 3 pisos | inclinado, 9° | Se hunde de un lado, sin caer |
| Niigata 1964 | Pilotes | en pie, 0° | El suelo baja y deja ver la parte alta de los pilotes |
| Colombia 2026 | ninguno | inclinado, 22° | Se hunde de un lado, sin caer |
| Colombia 2026 | Frágil | colapso | Los pisos se aplastan de abajo hacia arriba, con escombros |
| Colombia 2026 | Pilotes | en pie, 0° | Igual que Niigata con pilotes |
| Control: arena densa | ninguno | en pie, 0° | Solo oscila |
| Control: arena densa | Caída: Vuelco | vuelco (forzado), 90° | Vuelca aunque el suelo no se licúa |
| Control: arena densa | Caída: Colapso | colapso (forzado) | Colapsa aunque la estructura resistiría |

## P14. Escenario personalizado

1. Elige **Personalizado** y pon Magnitud 8.
2. Elige Kobe y vuelve a **Personalizado**.

**Esperado:** recupera Magnitud 8. En **Aceleración pico**, al pulsar **Registrada** desaparece Distancia y aparece un control en g. Los valores se pierden al recargar la página.

## Lo que estas pruebas no validan

Confirman coherencia interna, no que el modelo sea correcto frente a la realidad. La precisión física requiere revisar las ecuaciones contra sus fuentes. Los umbrales de caída del edificio son didácticos y los volcanes son ilustrativos.
