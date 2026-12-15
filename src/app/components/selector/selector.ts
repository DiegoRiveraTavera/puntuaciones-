import { Component, ElementRef, EventEmitter, HostListener, Input, Output, ViewChild, forwardRef, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface OpcionSelector {
  valor: string;
  etiqueta: string;
  deshabilitada?: boolean;
}

let contador = 0;

/**
 * Selector desplegable con el estilo de la app (reemplaza al <select> nativo, cuya lista
 * la dibuja el sistema operativo y no se puede diseñar).
 * Sirve con [(ngModel)] o con [valor] + (valorCambio). Teclado: ↑ ↓ Enter Esc.
 */
@Component({
  selector: 'app-selector',
  standalone: true,
  templateUrl: './selector.html',
  styleUrl: './selector.css',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectorComponent), multi: true }],
})
export class SelectorComponent implements ControlValueAccessor {
  @Input() opciones: OpcionSelector[] = [];
  /** Atajo: lista de textos (valor = etiqueta) */
  @Input() set textos(lista: string[] | null | undefined) {
    this.opciones = (lista ?? []).map(t => ({ valor: t, etiqueta: t }));
  }
  @Input() placeholder = 'Elige una opción';
  /** Si se puede regresar a "sin elegir" (aparece como primera opción) */
  @Input() vacio: string | null = null;
  @Input() set valor(v: string | null | undefined) { this.actual.set(v ?? ''); }
  @Input() set deshabilitado(v: boolean) { this.inactivo.set(!!v); }
  @Input() etiquetaAccesible = '';
  @Output() valorCambio = new EventEmitter<string>();

  @ViewChild('disparador') disparador?: ElementRef<HTMLButtonElement>;

  readonly id = `selector-${++contador}`;
  readonly actual = signal('');
  readonly abierto = signal(false);
  readonly resaltado = signal(-1);
  readonly inactivo = signal(false);
  readonly posicion = signal<{ top: number; left: number; width: number; arriba: boolean }>({ top: 0, left: 0, width: 0, arriba: false });

  private alCambiar: (v: string) => void = () => {};
  private alTocar: () => void = () => {};

  constructor(private host: ElementRef<HTMLElement>) {}

  get lista(): OpcionSelector[] {
    return this.vacio !== null ? [{ valor: '', etiqueta: this.vacio }, ...this.opciones] : this.opciones;
  }

  get etiquetaActual(): string {
    const v = this.actual();
    if (!v) return '';
    return this.opciones.find(o => o.valor === v)?.etiqueta ?? v;
  }

  alternar(): void {
    this.abierto() ? this.cerrar() : this.abrir();
  }

  abrir(): void {
    if (this.inactivo()) return;
    this.ubicar();
    const i = this.lista.findIndex(o => o.valor === this.actual());
    this.resaltado.set(i >= 0 ? i : this.siguienteHabilitada(-1, 1));
    this.abierto.set(true);
  }

  cerrar(): void {
    if (!this.abierto()) return;
    this.abierto.set(false);
    this.alTocar();
  }

  elegir(o: OpcionSelector): void {
    if (o.deshabilitada) return;
    this.actual.set(o.valor);
    this.alCambiar(o.valor);
    this.valorCambio.emit(o.valor);
    this.cerrar();
    this.disparador?.nativeElement.focus();
  }

  teclado(e: KeyboardEvent): void {
    const n = this.lista.length;
    if (!n) return;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault();
        if (!this.abierto()) { this.abrir(); return; }
        this.resaltado.set(this.siguienteHabilitada(this.resaltado(), e.key === 'ArrowDown' ? 1 : -1));
        this.desplazarAResaltado();
        break;
      }
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (!this.abierto()) { this.abrir(); return; }
        if (this.resaltado() >= 0) this.elegir(this.lista[this.resaltado()]);
        break;
      case 'Escape':
        if (this.abierto()) { e.preventDefault(); this.cerrar(); }
        break;
      case 'Tab':
        this.cerrar();
        break;
    }
  }

  private siguienteHabilitada(desde: number, paso: number): number {
    const l = this.lista;
    for (let k = 1; k <= l.length; k++) {
      const i = (desde + paso * k + l.length) % l.length;
      if (!l[i].deshabilitada) return i;
    }
    return -1;
  }

  private desplazarAResaltado(): void {
    queueMicrotask(() => {
      const li = document.getElementById(`${this.id}-op-${this.resaltado()}`);
      li?.scrollIntoView({ block: 'nearest' });
    });
  }

  /** La lista se dibuja fija en pantalla, pegada al botón (arriba si abajo no cabe) */
  private ubicar(): void {
    const b = this.disparador?.nativeElement.getBoundingClientRect();
    if (!b) return;
    const alto = Math.min(280, this.lista.length * 44 + 12);
    const arriba = b.bottom + alto + 8 > window.innerHeight && b.top > alto + 8;
    this.posicion.set({ top: arriba ? b.top - 6 : b.bottom + 6, left: b.left, width: b.width, arriba });
  }

  /** Tocar fuera cierra la lista */
  @HostListener('document:pointerdown', ['$event'])
  fuera(e: PointerEvent): void {
    if (this.abierto() && !this.host.nativeElement.contains(e.target as Node)) this.cerrar();
  }

  /** Si la página se desplaza o cambia de tamaño, la lista sigue al botón */
  @HostListener('window:resize')
  @HostListener('document:scroll')
  alMoverse(): void {
    if (this.abierto()) this.ubicar();
  }

  // ControlValueAccessor (para [(ngModel)])
  writeValue(v: string | null): void { this.actual.set(v ?? ''); }
  registerOnChange(fn: (v: string) => void): void { this.alCambiar = fn; }
  registerOnTouched(fn: () => void): void { this.alTocar = fn; }
  setDisabledState(d: boolean): void { this.inactivo.set(d); }
}
