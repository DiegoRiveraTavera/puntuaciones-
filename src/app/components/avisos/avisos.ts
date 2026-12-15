import { Component, OnDestroy, effect, signal } from '@angular/core';
import { Aviso, avisos } from '../../services/avisos/avisos';

/** Pila de avisos flotantes. Se pone una sola vez, en app.html. */
@Component({
  selector: 'app-avisos',
  standalone: true,
  templateUrl: './avisos.html',
  styleUrl: './avisos.css',
})
export class AvisosComponent implements OnDestroy {
  readonly lista = avisos.lista;
  /** ids que están saliendo (animación de salida antes de quitarlos) */
  readonly saliendo = signal<ReadonlySet<number>>(new Set());
  private relojes = new Map<number, ReturnType<typeof setTimeout>>();

  constructor() {
    // Cada aviso nuevo se cierra solo: 4 s los normales, 6 s los errores
    effect(() => {
      for (const a of this.lista()) if (!this.relojes.has(a.id)) this.programar(a);
    });
  }

  duracion(a: Aviso): number {
    return a.tipo === 'error' ? 6000 : a.accion ? 5000 : 4000;
  }

  private programar(a: Aviso, ms = this.duracion(a)): void {
    this.relojes.set(a.id, setTimeout(() => this.cerrar(a.id), ms));
  }

  /** Mientras el mouse o el dedo está encima, el aviso no se cierra */
  pausar(a: Aviso): void {
    clearTimeout(this.relojes.get(a.id));
  }

  reanudar(a: Aviso): void {
    clearTimeout(this.relojes.get(a.id));
    this.programar(a, 2000);
  }

  usarAccion(a: Aviso): void {
    a.accion?.hacer();
    this.cerrar(a.id);
  }

  cerrar(id: number): void {
    clearTimeout(this.relojes.get(id));
    this.saliendo.update(s => new Set(s).add(id));
    setTimeout(() => {
      avisos.cerrar(id);
      this.relojes.delete(id);
      this.saliendo.update(s => { const n = new Set(s); n.delete(id); return n; });
    }, 200);
  }

  ngOnDestroy(): void {
    this.relojes.forEach(r => clearTimeout(r));
  }
}
