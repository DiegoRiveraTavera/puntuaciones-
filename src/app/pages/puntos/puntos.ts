import { Component, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavbarComponent } from '../../components/navbar/navbar';
import { FutterComponent } from '../../components/futter/futter';
import { SelectorComponent } from '../../components/selector/selector';
import { hoyLocal } from '../../services/datos/datos';
import { avisos } from '../../services/avisos/avisos';
import {
  MAX_PUNTOS_EXTRA, PuntoExtra, PuntosExtraRepositorio, mensajePuntosExtra, validarPuntoExtra,
} from '../../services/puntos-extra/puntos-extra';

/** Pestaña «Puntos + / −»: puntos sueltos que se ganan o se pierden y cuentan en el ranking. */
@Component({
  selector: 'app-puntos',
  standalone: true,
  imports: [FormsModule, NavbarComponent, FutterComponent, SelectorComponent],
  templateUrl: './puntos.html',
  styleUrl: './puntos.css',
})
export class Puntos implements OnInit {
  readonly fecha = hoyLocal();
  readonly maxPuntos = MAX_PUNTOS_EXTRA;

  escuadras = signal<string[]>([]);
  movimientos = signal<PuntoExtra[]>([]);
  cargando = signal(true);
  guardando = signal(false);
  error = signal('');

  // Formulario
  escuadra = '';
  signo = signal<1 | -1>(1);
  cantidad: number | null = null;

  /** Suma del día por escuadra, de mayor a menor */
  readonly balance = computed(() => {
    const m = new Map<string, number>();
    for (const p of this.movimientos()) m.set(p.escuadra, (m.get(p.escuadra) ?? 0) + p.puntos);
    return [...m.entries()].map(([escuadra, total]) => ({ escuadra, total })).sort((a, b) => b.total - a.total);
  });

  constructor(private repo: PuntosExtraRepositorio = new PuntosExtraRepositorio()) {}

  ngOnInit(): void {
    this.cargar();
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set('');
    try {
      const r = await this.repo.cargar(this.fecha);
      this.escuadras.set(r.escuadras);
      this.movimientos.set(r.puntos);
    } catch (e) {
      this.error.set(mensajePuntosExtra(e));
    } finally {
      this.cargando.set(false);
    }
  }

  async agregar(): Promise<void> {
    if (this.guardando()) return;
    const puntos = this.signo() * Math.trunc(Number(this.cantidad) || 0);
    const problema = validarPuntoExtra(this.escuadra, puntos);
    if (problema) {
      avisos.error('Falta un dato', problema);
      return;
    }
    this.guardando.set(true);
    try {
      const nuevo = await this.repo.agregar(this.fecha, this.escuadra, puntos);
      this.movimientos.update(l => [nuevo, ...l]);
      avisos.exito(`${this.texto(puntos)} para ${nuevo.escuadra}`);
      this.cantidad = null;
    } catch (e) {
      avisos.error('No se guardaron los puntos', mensajePuntosExtra(e));
    } finally {
      this.guardando.set(false);
    }
  }

  async eliminar(p: PuntoExtra): Promise<void> {
    try {
      await this.repo.eliminar(p.id);
      this.movimientos.update(l => l.filter(x => x.id !== p.id));
      avisos.info(`Se eliminaron ${this.texto(p.puntos)} de ${p.escuadra}`, undefined, {
        texto: 'Deshacer',
        hacer: () => this.restaurar(p),
      });
    } catch (e) {
      avisos.error('No se eliminó el movimiento', mensajePuntosExtra(e));
    }
  }

  private async restaurar(p: PuntoExtra): Promise<void> {
    try {
      const otra = await this.repo.agregar(this.fecha, p.escuadra, p.puntos);
      this.movimientos.update(l => [otra, ...l]);
      avisos.exito('Movimiento restaurado', `${this.texto(p.puntos)} para ${p.escuadra}`);
    } catch (e) {
      avisos.error('No se pudo restaurar', mensajePuntosExtra(e));
    }
  }

  texto(puntos: number): string {
    return `${puntos > 0 ? '+' : '−'}${Math.abs(puntos)} ${Math.abs(puntos) === 1 ? 'punto' : 'puntos'}`;
  }

  hora(iso: string): string {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
  }
}
