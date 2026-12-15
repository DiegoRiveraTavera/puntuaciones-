/**
 * Cursos, pruebas y adeudo de Formación + validación de Puntos + / −.
 * Reglas (las dio la jefatura):
 *   curso:  Iniciados 10 · Soldados 20 · Caballeros 25 · CDJ 25 (se pueden tener varios)
 *   prueba: Iniciados 5  · Soldados 10 · Caballeros 15 · CDJ 15 (por cada prueba que pasó)
 *   adeudo: el de sábados anteriores + la cuota del día − lo que pagó
 */
import {
  escribirCursos, escribirPruebas, leerCursos, leerPruebas, puntosCursos, puntosPruebas, MAX_PRUEBAS,
} from '../services/formacion/cursos';
import { validarPuntoExtra } from '../services/puntos-extra/puntos-extra';
import { Formacion } from '../pages/formacion/formacion';
import { FormacionRepositorio, formacionVacia } from '../services/formacion/formacion-repositorio';

describe('Formación · cursos y pruebas', () => {
  it('CUR-01 cada curso vale lo indicado y se pueden sumar varios', () => {
    expect(puntosCursos('iniciados')).toBe(10);
    expect(puntosCursos('soldados')).toBe(20);
    expect(puntosCursos('caballeros')).toBe(25);
    expect(puntosCursos('cdj')).toBe(25);
    expect(puntosCursos('iniciados,soldados,caballeros,cdj')).toBe(80);
  });

  it('CUR-02 cada prueba vale según su curso', () => {
    expect(puntosPruebas('iniciados:1')).toBe(5);
    expect(puntosPruebas('soldados:1')).toBe(10);
    expect(puntosPruebas('caballeros:1')).toBe(15);
    expect(puntosPruebas('cdj:1')).toBe(15);
    expect(puntosPruebas('iniciados:2,cdj:3')).toBe(2 * 5 + 3 * 15);
  });

  it('CUR-03 un curso repetido o desconocido no suma de más', () => {
    expect(leerCursos('soldados, SOLDADOS ,fantasma')).toEqual(['soldados']);
    expect(puntosCursos('soldados,soldados')).toBe(20);
    expect(puntosCursos('texto libre de antes')).toBe(0);
  });

  it('CUR-04 las pruebas ignoran negativos, decimales y cantidades exageradas', () => {
    expect(leerPruebas('iniciados:-3,soldados:2.9,cdj:abc')).toEqual({ soldados: 2 });
    expect(leerPruebas(`caballeros:${MAX_PRUEBAS + 100}`)).toEqual({ caballeros: MAX_PRUEBAS });
  });

  it('CUR-05 se guardan en el texto de la base y se leen igual (ida y vuelta)', () => {
    const texto = escribirCursos(['cdj', 'iniciados']);
    expect(texto).toBe('iniciados,cdj');
    expect(leerCursos(texto)).toEqual(['iniciados', 'cdj']);
    const p = escribirPruebas({ soldados: 2, cdj: 0, iniciados: 1 });
    expect(p).toBe('iniciados:1,soldados:2');
    expect(leerPruebas(p)).toEqual({ iniciados: 1, soldados: 2 });
  });
});

describe('Formación · pantalla (cursos, pruebas y adeudo)', () => {
  let f: Formacion;
  beforeEach(() => {
    f = new Formacion({} as FormacionRepositorio);
    f.datos = { RRMS: formacionVacia() };
    f.seleccionar('RRMS');
  });

  it('PAN-01 los cursos y pruebas de un miembro con nombre suman al total de Formación', () => {
    const m = f.datosActuales!.miembros[0];
    m.nombre = 'Ana';
    f.alternarCurso(m, 'iniciados');
    f.alternarCurso(m, 'soldados');
    f.cambiarPruebas(m, 'iniciados', 2);
    expect(f.puntosMiembro(m)).toBe(10 + 20 + 2 * 5);
    expect(f.getPuntosCursos()).toBe(30);
    expect(f.getPuntosPruebas()).toBe(10);
    expect(f.getTotalPuntos()).toBe(40);
  });

  it('PAN-02 tocar un curso otra vez lo quita', () => {
    const m = f.datosActuales!.miembros[0];
    m.nombre = 'Ana';
    f.alternarCurso(m, 'cdj');
    f.alternarCurso(m, 'cdj');
    expect(f.tieneCurso(m, 'cdj')).toBeFalse();
    expect(f.getPuntosCursos()).toBe(0);
  });

  it('PAN-03 un renglón sin nombre no suma aunque tenga cursos', () => {
    const m = f.datosActuales!.miembros[1];
    m.cursos = 'caballeros';
    m.pruebas = 'caballeros:3';
    expect(f.getTotalPuntos()).toBe(0);
  });

  it('PAN-04 adeudo: debía 1000, paga 300 → quedan 700; al siguiente sábado se suma su cuota', () => {
    // Sábado 1: cuota 1000, pagó 300
    f.datosActuales!.extras = { adeudo: 1000, cuotas: 300 };
    expect(f.getAdeudo()).toBe(700);
    // Sábado 2: arrastra 700, cuota 200 y no paga → 900
    f.adeudoAnterior = { RRMS: 700 };
    f.datosActuales!.extras = { adeudo: 200, cuotas: 0 };
    expect(f.getAdeudoAnterior()).toBe(700);
    expect(f.getAdeudo()).toBe(900);
    // Si paga más de lo que debe queda saldo a favor (negativo)
    f.datosActuales!.extras = { adeudo: 200, cuotas: 1000 };
    expect(f.getAdeudo()).toBe(-100);
  });
});

describe('Puntos + / − · validación', () => {
  it('PEX-01 acepta sumas y restas', () => {
    expect(validarPuntoExtra('RRMS', 15)).toBe('');
    expect(validarPuntoExtra('RRMS', -5)).toBe('');
  });
  it('PEX-02 rechaza sin escuadra, 0 puntos, decimales o fuera de rango', () => {
    expect(validarPuntoExtra('', 5)).toContain('escuadra');
    expect(validarPuntoExtra('RRMS', 0)).toContain('puntos');
    expect(validarPuntoExtra('RRMS', 2.5)).toContain('puntos');
    expect(validarPuntoExtra('RRMS', 5000)).toContain('1000');
  });
});
