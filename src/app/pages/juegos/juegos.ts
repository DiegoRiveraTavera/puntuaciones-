import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NavbarComponent } from '../../components/navbar/navbar';
import { FutterComponent } from "../../components/futter/futter";
import { Enfrentamiento, Juego, JuegosRepositorio, nuevoIdCliente, Rol } from '../../services/juegos/juegos-repositorio';
import { hoyLocal } from '../../services/datos/datos';
import { mensajeError } from '../../services/supabase/supabase';
import { validarJuegos } from '../../services/juegos/validacion-juego';
import { avisos } from '../../services/avisos/avisos';
import { OpcionSelector, SelectorComponent } from '../../components/selector/selector';

@Component({
  selector: 'app-juegos',
  standalone: true,
  imports: [NavbarComponent, CommonModule, FormsModule, FutterComponent, SelectorComponent],
  templateUrl: './juegos.html',
  styleUrl: './juegos.css'
})
export class Juegos implements OnInit {
  // Escuadras que se pueden elegir: las registradas en Inicio para hoy (se cargan de la base)
  escuadrasDisponibles: string[] = [];
  fecha = hoyLocal();

  juegos: Juego[] = [];
  juegoActivo: Juego | null = null;
  // Signals: la app es zoneless y estos valores cambian cuando responde el servidor
  guardado = signal(false);
  errorGuardado = signal('');
  cargando = signal(false);
  guardando = signal(false);
  // Práctica 12: aviso mientras se reintenta un guardado por falla de red
  reintento = signal('');

  // Form nuevo juego
  nuevoNombre = '';
  nuevoValor = 0;

  // El repositorio se inyecta; con `new Juegos()` (pruebas unitarias) se usa uno nuevo
  constructor(private repo: JuegosRepositorio = new JuegosRepositorio()) {}

  // Al entrar se cargan desde la base de datos los juegos del día
  ngOnInit() {
    this.cargar();
  }

  async cargar() {
    this.cargando.set(true);
    this.errorGuardado.set('');
    try {
      const datos = await this.repo.cargar(this.fecha);
      this.escuadrasDisponibles = datos.escuadras;
      this.juegos = datos.juegos;
      this.juegoActivo = datos.juegos[0] ?? null;
    } catch (e) {
      this.errorGuardado.set(mensajeError(e));
    } finally {
      this.cargando.set(false);
    }
  }

  agregarJuego() {
    if (!this.nuevoNombre.trim() || this.nuevoValor <= 0) return;
    const juego: Juego = {
      id: Date.now(),
      idCliente: nuevoIdCliente(),   // llave de idempotencia (Práctica 12)
      nombre: this.nuevoNombre.trim(),
      valor: this.nuevoValor,
      roles: []
    };
    this.juegos.push(juego);
    this.juegoActivo = juego;
    this.nuevoNombre = '';
    this.nuevoValor = 0;
  }

  agregarRol(juego: Juego) {
    juego.roles.push({
      numero: juego.roles.length + 1,
      enfrentamientos: []
    });
  }

  agregarEnfrentamiento(rol: Rol) {
    rol.enfrentamientos.push({
      escuadras: ['', ''],
      ganador: ''
    });
  }

  agregarEscuadraAlEnfrentamiento(enf: Enfrentamiento) {
    enf.escuadras.push('');
  }

  quitarEscuadraDelEnfrentamiento(enf: Enfrentamiento, index: number) {
    if (enf.escuadras.length <= 2) return;
    // REQ-12: se guarda el nombre ANTES de quitarla; antes se comparaba después del
    // splice, con la escuadra que ocupaba ese lugar, y la ganadora conservaba sus puntos
    const quitada = enf.escuadras[index];
    const ganadorAntes = enf.ganador;
    enf.escuadras.splice(index, 1);
    if (quitada && enf.ganador === quitada) enf.ganador = '';
    avisos.info(quitada ? `Se quitó «${quitada}» del enfrentamiento` : 'Se quitó la escuadra', 'Toca Guardar para confirmarlo.', {
      texto: 'Deshacer',
      hacer: () => { enf.escuadras.splice(index, 0, quitada); enf.ganador = ganadorAntes; },
    });
  }

  /** Opciones del selector de ganador: solo escuadras ya elegidas en el enfrentamiento */
  opcionesGanador(enf: Enfrentamiento): OpcionSelector[] {
    return [...new Set(enf.escuadras.filter(e => !!e))].map(e => ({ valor: e, etiqueta: e }));
  }

  eliminarEnfrentamiento(rol: Rol, index: number) {
    const [quitado] = rol.enfrentamientos.splice(index, 1);
    if (!quitado) return;
    avisos.info('Se eliminó el enfrentamiento', 'Toca Guardar para confirmarlo.', {
      texto: 'Deshacer',
      hacer: () => rol.enfrentamientos.splice(index, 0, quitado),
    });
  }

  eliminarRol(juego: Juego, index: number) {
    const [quitado] = juego.roles.splice(index, 1);
    juego.roles.forEach((r, i) => r.numero = i + 1);
    if (!quitado) return;
    avisos.info(`Se eliminó el rol ${index + 1}`, 'Toca Guardar para confirmarlo.', {
      texto: 'Deshacer',
      hacer: () => {
        juego.roles.splice(index, 0, quitado);
        juego.roles.forEach((r, i) => r.numero = i + 1);
      },
    });
  }

  getPuntosEscuadra(escuadra: string): number {
    let total = 0;
    this.juegos.forEach(j => {
      j.roles.forEach(r => {
        r.enfrentamientos.forEach(enf => {
          if (enf.ganador === escuadra) total += j.valor;
        });
      });
    });
    return total;
  }

  getResumen(): { nombre: string; puntos: number }[] {
    // Se cuentan las escuadras de la lista y también cualquier ganadora que no esté en ella
    const ganadoras = this.juegos.flatMap(j => j.roles.flatMap(r => r.enfrentamientos.map(e => e.ganador)));
    const nombres = [...new Set([...this.escuadrasDisponibles, ...ganadoras.filter(Boolean)])];
    return nombres
      .map(e => ({ nombre: e, puntos: this.getPuntosEscuadra(e) }))
      .filter(e => e.puntos > 0)
      .sort((a, b) => b.puntos - a.puntos);
  }

  async guardar() {
    if (this.guardando()) return;
    this.errorGuardado.set('');
    this.guardado.set(false);

    // Un ganador debe ser una de las escuadras del enfrentamiento
    for (const j of this.juegos) for (const r of j.roles) for (const e of r.enfrentamientos) {
      if (e.ganador && !e.escuadras.includes(e.ganador)) e.ganador = '';
    }

    // Práctica 13-14: reglas del juego (nombre, valor 1–1000, escuadras distintas) antes de enviar
    const errores = validarJuegos(this.juegos);
    if (errores.length) {
      this.errorGuardado.set(errores[0]);
      avisos.error('No se guardaron los juegos', this.errorGuardado());
      return;
    }

    this.guardando.set(true);
    try {
      // Se guarda en Supabase; el mensaje de éxito solo sale si el servidor confirmó
      const ids = await this.repo.guardar(this.fecha, this.juegos, {
        alReintentar: (n, total) => this.reintento.set(`Sin respuesta del servidor; reintentando (${n} de ${total})…`),
      });
      this.juegos.forEach(j => { const id = ids.get(j.id); if (id !== undefined) j.dbId = id; });
      this.guardado.set(true);
      setTimeout(() => this.guardado.set(false), 3000);
      avisos.exito('Juegos guardados', 'Los resultados ya cuentan para el ranking.');
    } catch (e) {
      this.errorGuardado.set(mensajeError(e));
      avisos.error('No se guardaron los juegos', this.errorGuardado());
    } finally {
      this.guardando.set(false);
      this.reintento.set('');
    }
  }

  trackByIndex(index: number) { return index; }
}