import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NavbarComponent } from '../../components/navbar/navbar';
import { FutterComponent } from "../../components/futter/futter";
import { hoyLocal } from '../../services/datos/datos';
import { mensajeError } from '../../services/supabase/supabase';
import { avisos } from '../../services/avisos/avisos';
import { SelectorComponent } from '../../components/selector/selector';
import { DatosFormacion, FormacionRepositorio, Miembro, formacionVacia } from '../../services/formacion/formacion-repositorio';
import { CURSOS, MAX_PRUEBAS, escribirCursos, escribirPruebas, leerCursos, leerPruebas, puntosCursos, puntosPruebas } from '../../services/formacion/cursos';

@Component({
  selector: 'app-formacion',
  standalone: true,
  imports: [NavbarComponent, CommonModule, FormsModule, FutterComponent, SelectorComponent],
  templateUrl: './formacion.html',
  styleUrl: './formacion.css'
})
export class Formacion implements OnInit {
  // Escuadras que se pueden elegir: las registradas en Inicio para hoy (se cargan de la base)
  escuadrasDisponibles: string[] = [];
  escuadraSeleccionada = '';
  fecha = hoyLocal();
  // Signals: la app es zoneless y estos valores cambian cuando responde el servidor
  guardado = signal(false);
  errorGuardado = signal('');
  cargando = signal(false);
  guardando = signal(false);

  datos: { [escuadra: string]: DatosFormacion } = {};
  /** Adeudo que cada escuadra arrastra de sábados anteriores (lo calcula el repositorio) */
  adeudoAnterior: Record<string, number> = {};

  readonly cursos = CURSOS;
  readonly maxPruebas = MAX_PRUEBAS;

  // El repositorio se inyecta; con `new Formacion()` (pruebas unitarias) se usa uno nuevo
  constructor(private repo: FormacionRepositorio = new FormacionRepositorio()) {}

  // Al entrar se carga de la base de datos lo registrado hoy
  ngOnInit() {
    this.cargar();
  }

  async cargar() {
    this.cargando.set(true);
    this.errorGuardado.set('');
    try {
      const r = await this.repo.cargar(this.fecha);
      this.escuadrasDisponibles = r.escuadras;
      this.datos = r.datos;
      this.adeudoAnterior = r.adeudoAnterior ?? {};
    } catch (e) {
      this.errorGuardado.set(mensajeError(e));
    } finally {
      this.cargando.set(false);
    }
  }

  get datosActuales(): DatosFormacion | null {
    return this.escuadraSeleccionada
      ? this.datos[this.escuadraSeleccionada]
      : null;
  }

  seleccionar(nombre: string) {
    this.escuadraSeleccionada = nombre;
    this.guardado.set(false);
    if (nombre && !this.datos[nombre]) this.datos[nombre] = formacionVacia();
  }

  // ── Cálculo de puntos (de una escuadra cualquiera; por defecto la seleccionada) ──
  getMiembrosConUniforme(d = this.datosActuales): number {
    if (!d) return 0;
    return d.miembros.filter(m => m.uniforme && m.nombre.trim()).length;
  }

  getPuntosUniforme(d = this.datosActuales): number {
    if (!d) return 0;
    let pts = this.getMiembrosConUniforme(d) * 10;
    if (d.uniformeJefe) pts += 10;
    return pts;
  }

  getPuntosMateriales(d = this.datosActuales): number {
    if (!d) return 0;
    const m = d.materiales;
    return ((m.tecnica || 0) + (m.quizz || 0) + (m.juegos || 0)) * 10;
  }

  getPuntosExtras(d = this.datosActuales): number {
    if (!d) return 0;
    const accesorios = [d.banderin, d.bandera, d.escudo, d.bolsa, d.botiquin, d.biblia];
    return accesorios.filter(Boolean).length * 5;
  }

  // ── Cursos y pruebas (por miembro, solo cuentan los que tienen nombre) ──
  private conNombre(d: DatosFormacion | null): Miembro[] {
    return d ? d.miembros.filter(m => m.nombre.trim()) : [];
  }

  getPuntosCursos(d = this.datosActuales): number {
    return this.conNombre(d).reduce((s, m) => s + puntosCursos(m.cursos), 0);
  }

  getPuntosPruebas(d = this.datosActuales): number {
    return this.conNombre(d).reduce((s, m) => s + puntosPruebas(m.pruebas), 0);
  }

  puntosMiembro(m: Miembro): number {
    if (!m.nombre.trim()) return 0;
    return puntosCursos(m.cursos) + puntosPruebas(m.pruebas);
  }

  tieneCurso(m: Miembro, clave: string): boolean {
    return leerCursos(m.cursos).includes(clave);
  }

  alternarCurso(m: Miembro, clave: string): void {
    const actuales = leerCursos(m.cursos);
    m.cursos = escribirCursos(actuales.includes(clave) ? actuales.filter(c => c !== clave) : [...actuales, clave]);
    this.guardado.set(false);
  }

  pruebasDe(m: Miembro, clave: string): number {
    return leerPruebas(m.pruebas)[clave] ?? 0;
  }

  cambiarPruebas(m: Miembro, clave: string, valor: number | string | null): void {
    const p = leerPruebas(m.pruebas);
    p[clave] = Math.min(Math.max(Math.trunc(Number(valor) || 0), 0), MAX_PRUEBAS);
    m.pruebas = escribirPruebas(p);
    this.guardado.set(false);
  }

  getTotalPuntos(d = this.datosActuales): number {
    return this.getPuntosUniforme(d) + this.getPuntosMateriales(d) + this.getPuntosExtras(d)
      + this.getPuntosCursos(d) + this.getPuntosPruebas(d);
  }

  // ── Cuotas: el adeudo se arrastra de un sábado a otro ──
  // extras.adeudo = cuota del día (lo que debía pagar hoy) · extras.cuotas = lo que pagó hoy
  getAdeudoAnterior(): number {
    return this.escuadraSeleccionada ? this.adeudoAnterior[this.escuadraSeleccionada] ?? 0 : 0;
  }

  dinero(n: number): string {
    return n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2 });
  }

  /** Adeudo total después de este sábado = anterior + cuota del día − lo que pagó */
  getAdeudo(): number {
    if (!this.datosActuales) return 0;
    return this.getAdeudoAnterior() + (this.datosActuales.extras.adeudo || 0) - (this.datosActuales.extras.cuotas || 0);
  }

  async guardar() {
    if (this.guardando()) return;
    this.errorGuardado.set('');
    this.guardado.set(false);

    const filas = Object.entries(this.datos).map(([escuadra, d]) => {
      // Un campo numérico vacío cuenta como 0
      d.materiales = { tecnica: d.materiales.tecnica || 0, quizz: d.materiales.quizz || 0, juegos: d.materiales.juegos || 0 };
      d.extras = { cuotas: d.extras.cuotas || 0, adeudo: d.extras.adeudo || 0 };
      return { escuadra, datos: d, puntos: this.getTotalPuntos(d) };
    });

    // Validaciones antes de enviar (la base también las revisa)
    for (const { escuadra, datos: d } of filas) {
      const m = d.materiales;
      if ([m.tecnica, m.quizz, m.juegos].some(v => v < 0 || !Number.isInteger(v))) {
        this.errorGuardado.set(`${escuadra}: los materiales deben ser números enteros de 0 o más.`);
      avisos.error('No se guardó la formación', this.errorGuardado());
        return;
      }
      if (d.extras.cuotas < 0 || d.extras.adeudo < 0) {
        this.errorGuardado.set(`${escuadra}: las cuotas y el adeudo no pueden ser negativos.`);
      avisos.error('No se guardó la formación', this.errorGuardado());
        return;
      }
    }
    if (filas.length === 0) {
      this.errorGuardado.set('Elige una escuadra y captura sus datos antes de guardar.');
      avisos.error('No se guardó la formación', this.errorGuardado());
      return;
    }

    this.guardando.set(true);
    try {
      // Se guarda en Supabase; el mensaje de éxito solo sale si el servidor confirmó
      await this.repo.guardar(this.fecha, filas);
      this.guardado.set(true);
      setTimeout(() => this.guardado.set(false), 3000);
      avisos.exito('Formación guardada', 'Los puntos de formación ya están actualizados.');
    } catch (e) {
      this.errorGuardado.set(mensajeError(e));
      avisos.error('No se guardó la formación', this.errorGuardado());
    } finally {
      this.guardando.set(false);
    }
  }
}