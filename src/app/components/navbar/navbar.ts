import { AfterViewInit, Component, ViewChild, ElementRef, DestroyRef, inject, signal } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, of } from 'rxjs';
import { catchError, debounceTime, map, switchMap } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SearchService, SearchResult } from '../../services/search/search';
import { cerrarSesion } from '../../services/sesion/sesion';

type EstadoBusqueda = 'inactivo' | 'buscando' | 'listo' | 'error';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: '../navbar/navbar.html',
  styleUrl: '../navbar/navbar.css'
})
export class NavbarComponent implements AfterViewInit {
  @ViewChild('searchInput') searchInput!: ElementRef;
  @ViewChild('pestanas') pestanas?: ElementRef<HTMLElement>;

  tabs = [
    { label: 'Inicio',    route: '/inicio' },
    { label: 'Formación', route: '/formacion' },
    { label: 'Juegos',    route: '/juegos' },
    { label: 'Técnica',   route: '/tecnica' },
    { label: 'Puntos ±',  route: '/puntos' },
    { label: 'Lugares',   route: '/lugares' },
    { label: 'Acerca',    route: '/acerca' },
    { label: 'Estadísticas', route: '/estadisticas' },
    // Sesión (enlace de un solo uso): oculta por ahora, no se borra
    // { label: 'Sesion',    route: '/camara' },
  ];

  activeTab = 'Inicio';
  searchOpen = false;
  searchQuery = '';

  // REQ-15: la app es zoneless, así que los resultados van en signals para que la
  // pantalla se actualice en cuanto llega la respuesta (antes se veían "un paso atrasados").
  results = signal<SearchResult[]>([]);
  // REQ-17: estado explícito para distinguir "sin resultados" de "el servidor falló".
  estado = signal<EstadoBusqueda>('inactivo');

  private consultas = new Subject<string>();

  constructor(private router: Router, private searchService: SearchService) {
    // Cada pantalla crea su propio menú: se marca la pestaña de la dirección actual
    this.activeTab = this.tabs.find(tab => this.router.url.startsWith(tab.route))?.label ?? 'Inicio';
    this.consultas.pipe(
      debounceTime(250),
      // switchMap descarta respuestas viejas si el usuario sigue escribiendo
      switchMap(q => {
        if (q.trim().length < 2) return of({ ok: true, datos: [] as SearchResult[], vacia: true });
        this.estado.set('buscando');
        return this.searchService.search(q).pipe(
          map(datos => ({ ok: true, datos, vacia: false })),
          catchError(() => of({ ok: false, datos: [] as SearchResult[], vacia: false })),
        );
      }),
      takeUntilDestroyed(inject(DestroyRef)),
    ).subscribe(r => {
      this.results.set(r.datos);
      this.estado.set(r.vacia ? 'inactivo' : r.ok ? 'listo' : 'error');
    });
  }

  // Celular: la pestaña de la pantalla actual queda centrada en el slider
  ngAfterViewInit() {
    const fila = this.pestanas?.nativeElement;
    const activa = fila?.querySelector<HTMLElement>('.nav-tab.active');
    if (fila && activa && fila.scrollWidth > fila.clientWidth) {
      fila.scrollLeft = activa.offsetLeft - (fila.clientWidth - activa.offsetWidth) / 2;
    }
  }

  setActive(tab: { label: string; route: string }) {
    this.activeTab = tab.label;
    this.router.navigate([tab.route]);
  }

  toggleSearch() {
    this.searchOpen = !this.searchOpen;
    if (!this.searchOpen) {
      this.limpiar();
    } else {
      // foco automático al abrir
      setTimeout(() => this.searchInput?.nativeElement.focus(), 50);
    }
  }

  closeSearch() {
    this.searchOpen = false;
    this.limpiar();
  }

  onSearch() {
    this.consultas.next(this.searchQuery);
  }

  // Cierra la sesión de Supabase y regresa al login (Práctica 10)
  async salir() {
    await cerrarSesion();
    this.router.navigate(['/login']);
  }

  goTo(result: SearchResult) {
    this.router.navigate([result.route]);
    this.closeSearch();
  }

  private limpiar() {
    this.searchQuery = '';
    this.results.set([]);
    this.estado.set('inactivo');
    this.consultas.next('');
  }
}
