import { signal } from '@angular/core';

/**
 * Avisos flotantes (toasts) de toda la app: «se guardó», «no se pudo guardar», «se eliminó».
 *
 * Es un objeto único y no un servicio inyectable a propósito: las pruebas crean las pantallas
 * con `new Juegos()` (sin inyección de dependencias) y así pueden seguir haciéndolo.
 * Aquí solo se guarda la lista; los tiempos para cerrarlos los lleva el componente que los
 * dibuja, así las pruebas no quedan con temporizadores pendientes.
 */
export type TipoAviso = 'exito' | 'error' | 'info';

export interface AccionAviso {
  texto: string;
  hacer: () => void;
}

export interface Aviso {
  id: number;
  tipo: TipoAviso;
  titulo: string;
  detalle?: string;
  accion?: AccionAviso;
}

const MAXIMO = 3;

class Avisos {
  readonly lista = signal<Aviso[]>([]);
  private siguiente = 1;

  mostrar(tipo: TipoAviso, titulo: string, detalle?: string, accion?: AccionAviso): number {
    const aviso: Aviso = { id: this.siguiente++, tipo, titulo, detalle, accion };
    // Se quedan los más recientes; un aviso repetido idéntico reemplaza al anterior
    this.lista.update(l => [...l.filter(a => !(a.titulo === titulo && a.detalle === detalle)), aviso].slice(-MAXIMO));
    return aviso.id;
  }

  exito(titulo: string, detalle?: string, accion?: AccionAviso): number {
    return this.mostrar('exito', titulo, detalle, accion);
  }

  error(titulo: string, detalle?: string, accion?: AccionAviso): number {
    return this.mostrar('error', titulo, detalle, accion);
  }

  info(titulo: string, detalle?: string, accion?: AccionAviso): number {
    return this.mostrar('info', titulo, detalle, accion);
  }

  cerrar(id: number): void {
    this.lista.update(l => l.filter(a => a.id !== id));
  }
}

export const avisos = new Avisos();
