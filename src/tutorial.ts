// Lecciones del tutorial. Casillas numeradas por filas desde 0. Estado: 1 farol, 2 marca ×.
export type Step = {
  say: string;
  then?: string;                 // texto tras la primera jugada sin errores
  house?: boolean;               // avanza al tocar una casa con número
  need?: Record<number, number>; // avanza cuando estas casillas tienen este estado; las demás se bloquean
  ring?: number[];               // casillas resaltadas
};
export type Lesson = { rows: string[]; lamps?: number[]; marks?: boolean; steps: Step[]; good: string };

export const TUTORIAL: Lesson[] = [
  { rows: ['...'], steps: [{ say: 'Toca una calle para encender un farol.' }],
    good: 'La luz avanza en línea recta. Tu meta es iluminar todas las calles.' },
  { rows: ['#.#', '...', '#.#'], steps: [{ say: 'Un farol alumbra en las cuatro direcciones. ¿Dónde basta con uno solo?', ring: [4] }],
    good: 'Arriba, abajo, izquierda y derecha. Nunca en diagonal.' },
  { rows: ['..#..'], steps: [{ say: 'Las casas tapan la luz. Ilumina los dos lados.' }],
    good: 'La luz se detiene al chocar con una casa.' },
  { rows: ['..', '..'], lamps: [0, 1], steps: [{ say: 'Estos dos faroles se alumbran entre sí, y eso no vale. Toca uno para quitarlo y busca otro sitio.', then: 'Eso es. Queda una calle a oscuras: ilumínala sin que los faroles se vean.' }],
    good: 'Dos faroles nunca pueden verse. En diagonal no se ven.' },
  { rows: ['.2.'], steps: [
    { say: 'Toca la casa para ver qué casillas cuenta.', house: true, ring: [1] },
    { say: 'Pide 2 faroles pegados a ella. Ponlos.' }],
    good: 'El número dice cuántos faroles tocan la casa: ni más ni menos.' },
  { rows: ['...', '0..', '...'], marks: true, steps: [
    { say: 'Un 0 no quiere faroles al lado. Toca dos veces la casilla resaltada para marcarla con ×.', need: { 4: 2 }, ring: [4] },
    { say: 'La × es una nota para ti: esa calle también necesita luz. Ilumina todo; las diagonales del 0 no cuentan.' }],
    good: 'Usa la × para recordar dónde no va un farol.' },
  { rows: ['....', '#2.1', '0.1#', '....'], marks: true, steps: [
    { say: 'Vamos a razonar uno entero. Empieza por el 0: marca × en sus dos vecinas.', need: { 9: 2, 12: 2 }, ring: [9, 12] },
    { say: 'Ahora el 2: solo le quedan dos casillas libres. Pon un farol en cada una.', need: { 1: 1, 6: 1 }, ring: [1, 6] },
    { say: 'La × resaltada sigue a oscuras. ¿Desde qué calle le puede llegar la luz?', need: { 13: 1 }, ring: [9] }],
    good: 'Así se juega: busca lo que solo puede ser de una manera. Nunca hace falta adivinar.' },
];
export const MIRROR: Lesson[] = [
  { rows: ['..\\', '##.'], steps: [{ say: '¡Un espejo! Enciende un farol y mira qué hace la luz.' }],
    good: 'La luz dobla la esquina en el espejo. En el espejo no se ponen faroles.' },
];
