/**
 * Cursos del escuadrón y sus puntos (Formación).
 *  - Curso:  Iniciados 10 · Soldados 20 · Caballeros 25 · CDJ 25 (un miembro puede tener varios)
 *  - Prueba: Iniciados 5  · Soldados 10 · Caballeros 15 · CDJ 15 (por cada prueba que pasó)
 *
 * En la base se guardan en las columnas de texto que ya existían (formacion_miembros.cursos y
 * .pruebas), así no hubo que cambiar el esquema:
 *   cursos  = "iniciados,soldados"
 *   pruebas = "iniciados:2,cdj:1"
 */
export interface Curso {
  clave: string;
  nombre: string;
  corto: string;
  puntosCurso: number;
  puntosPrueba: number;
}

export const CURSOS: readonly Curso[] = [
  { clave: 'iniciados',  nombre: 'Iniciados',  corto: 'Ini', puntosCurso: 10, puntosPrueba: 5 },
  { clave: 'soldados',   nombre: 'Soldados',   corto: 'Sol', puntosCurso: 20, puntosPrueba: 10 },
  { clave: 'caballeros', nombre: 'Caballeros', corto: 'Cab', puntosCurso: 25, puntosPrueba: 15 },
  { clave: 'cdj',        nombre: 'CDJ',        corto: 'CDJ', puntosCurso: 25, puntosPrueba: 15 },
];

const POR_CLAVE = new Map(CURSOS.map(c => [c.clave, c]));
/** Máximo de pruebas por curso que se aceptan en un sábado */
export const MAX_PRUEBAS = 50;

/** "iniciados,soldados" → ['iniciados','soldados'] (ignora lo que no sea un curso conocido) */
export function leerCursos(texto: string | null | undefined): string[] {
  const vistos = new Set<string>();
  for (const parte of (texto ?? '').split(',')) {
    const clave = parte.trim().toLowerCase();
    if (POR_CLAVE.has(clave)) vistos.add(clave);
  }
  return CURSOS.map(c => c.clave).filter(c => vistos.has(c));
}

export function escribirCursos(claves: string[]): string {
  return leerCursos(claves.join(',')).join(',');
}

/** "iniciados:2,cdj:1" → { iniciados: 2, cdj: 1 } */
export function leerPruebas(texto: string | null | undefined): Record<string, number> {
  const r: Record<string, number> = {};
  for (const parte of (texto ?? '').split(',')) {
    const [k, v] = parte.split(':');
    const clave = (k ?? '').trim().toLowerCase();
    const n = Math.trunc(Number(v));
    if (POR_CLAVE.has(clave) && Number.isFinite(n) && n > 0) r[clave] = Math.min(n, MAX_PRUEBAS);
  }
  return r;
}

export function escribirPruebas(p: Record<string, number>): string {
  return CURSOS
    .map(c => [c.clave, Math.min(Math.max(Math.trunc(p[c.clave] || 0), 0), MAX_PRUEBAS)] as const)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${k}:${n}`)
    .join(',');
}

/** Puntos de un miembro por sus cursos y pruebas */
export function puntosCursos(cursos: string): number {
  return leerCursos(cursos).reduce((s, k) => s + POR_CLAVE.get(k)!.puntosCurso, 0);
}

export function puntosPruebas(pruebas: string): number {
  const p = leerPruebas(pruebas);
  return Object.entries(p).reduce((s, [k, n]) => s + POR_CLAVE.get(k)!.puntosPrueba * n, 0);
}
