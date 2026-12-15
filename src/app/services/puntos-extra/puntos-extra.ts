import { Injectable } from '@angular/core';
import { supabase, mensajeError } from '../supabase/supabase';
import { asegurarEscuadra, listarEscuadras, obtenerSesion } from '../datos/datos';
import { escuadrasParaElegir } from '../juegos/juegos-repositorio';

/** Un movimiento de puntos sueltos (+ o −) de una escuadra en un sábado. */
export interface PuntoExtra {
  id: number;
  escuadra: string;
  puntos: number;
  creadoEn: string;
}

export const MAX_PUNTOS_EXTRA = 1000;

/** Revisa un movimiento antes de mandarlo (la base también lo revisa). Devuelve el error o ''. */
export function validarPuntoExtra(escuadra: string, puntos: number): string {
  if (!escuadra) return 'Elige una escuadra.';
  if (!Number.isInteger(puntos) || puntos === 0) return 'Escribe cuántos puntos (un número entero mayor que 0).';
  if (Math.abs(puntos) > MAX_PUNTOS_EXTRA) return `Los puntos no pueden pasar de ${MAX_PUNTOS_EXTRA}.`;
  return '';
}

/** Mensaje claro si todavía no se ejecutó supabase/04_puntos_extra.sql */
export function mensajePuntosExtra(error: unknown): string {
  const e = error as { code?: string; message?: string } | null;
  if (e?.code === '42P01' || e?.code === 'PGRST205' || /puntos_extra/.test(e?.message ?? '')) {
    return 'Falta crear la tabla de puntos en Supabase: ejecuta el archivo supabase/04_puntos_extra.sql en el SQL Editor.';
  }
  return mensajeError(error);
}

interface FilaPuntoExtra {
  id: number;
  puntos: number;
  creado_en: string;
  escuadra: { nombre: string } | null;
}

/** Acceso a la tabla puntos_extra (pestaña Puntos + / −). Inyectable para usar un doble en pruebas. */
@Injectable({ providedIn: 'root' })
export class PuntosExtraRepositorio {

  async cargar(fecha: string): Promise<{ escuadras: string[]; puntos: PuntoExtra[] }> {
    const escuadras = await escuadrasParaElegir(fecha);
    const sesionId = await obtenerSesion(fecha, false);
    if (sesionId === null) return { escuadras, puntos: [] };
    const { data, error } = await supabase()
      .from('puntos_extra')
      .select('id, puntos, creado_en, escuadra:escuadras ( nombre )')
      .eq('sesion_id', sesionId)
      .order('creado_en', { ascending: false });
    if (error) throw error;
    const puntos = ((data ?? []) as unknown as FilaPuntoExtra[]).map(f => ({
      id: f.id, puntos: f.puntos, creadoEn: f.creado_en, escuadra: f.escuadra?.nombre ?? '—',
    }));
    return { escuadras, puntos };
  }

  async agregar(fecha: string, escuadra: string, puntos: number): Promise<PuntoExtra> {
    const sb = supabase();
    const sesionId = (await obtenerSesion(fecha, true)) as number;
    const escuadraId = await asegurarEscuadra(escuadra, await listarEscuadras());
    // La escuadra participa en la sesión del día (para que cuente en el ranking)
    const { error: errSesion } = await sb.from('sesion_escuadras')
      .upsert({ sesion_id: sesionId, escuadra_id: escuadraId }, { ignoreDuplicates: true });
    if (errSesion) throw errSesion;
    const { data, error } = await sb.from('puntos_extra')
      .insert({ sesion_id: sesionId, escuadra_id: escuadraId, puntos })
      .select('id, puntos, creado_en')
      .single();
    if (error) throw error;
    return { id: data.id, puntos: data.puntos, creadoEn: data.creado_en, escuadra };
  }

  async eliminar(id: number): Promise<void> {
    const { error } = await supabase().from('puntos_extra').delete().eq('id', id);
    if (error) throw error;
  }
}
