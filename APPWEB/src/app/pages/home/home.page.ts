import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { addIcons } from 'ionicons';
import {
  addCircleOutline,
  arrowForwardOutline,
  fileTrayFullOutline,
  optionsOutline,
} from 'ionicons/icons';

import {
  AuthService,
  AuthUser,
  UserRole,
} from '../../services/auth/auth.service';

interface HomeAction {
  title: string;
  description: string;
  label: string;
  route: string;
  icon: string;
}

@Component({
  selector: 'app-home',
  standalone: false,
  templateUrl: './home.page.html',
  styleUrls: ['./home.page.scss'],
})
export class HomePage {
  user: AuthUser | null = null;
  dashboardActive = false;
  availableTickets: number | null = null;

  readonly roleLabels: Record<UserRole, string> = {
    usuario: 'Usuario final',
    analista: 'Analista TI',
    administrador: 'Administrador TI',
  };

  readonly introductions: Record<UserRole, string> = {
    usuario:
      'Registra tus solicitudes de soporte con la información que el equipo TI necesita para ayudarte.',
    analista:
      'Revisa las solicitudes pendientes, toma un ticket y organiza tu atención desde la bandeja de soporte.',
    administrador:
      'Coordina la atención del equipo TI y administra las reglas de los acuerdos de nivel de servicio.',
  };

  actions: HomeAction[] = [];

  constructor(
    private authService: AuthService,
    private router: Router
  ) {
    addIcons({
      addCircleOutline,
      arrowForwardOutline,
      fileTrayFullOutline,
      optionsOutline,
    });
  }

  get initials(): string {
    return (this.user?.name ?? '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part.charAt(0))
      .join('')
      .toUpperCase();
  }

  /* Activar dashboard al ingresar al Home */

  ionViewDidEnter(): void {
    this.dashboardActive = true;
  }

  /* Detener actualizaciones al abandonar el Home */

  ionViewWillLeave(): void {
    this.dashboardActive = false;
  }

  ionViewWillEnter(): void {
    this.user = this.authService.getUser();
    this.actions = [];
    this.availableTickets = null;

    if (!this.user) {
      void this.router.navigateByUrl('/login', {
        replaceUrl: true,
      });
      return;
    }

    if (this.user.role === 'usuario') {
      this.actions.push({
        title: 'Nueva solicitud',
        description:
          'Cuéntanos qué ocurrió, selecciona el área y registra tu requerimiento de soporte.',
        label: 'Crear ticket',
        route: '/ticket-create',
        icon: 'add-circle-outline',
      });

      this.actions.push({
        title: 'Mis solicitudes',
        description:
          'Consulta el estado de tus solicitudes, revisa su historial y las soluciones entregadas por el equipo TI.',
        label: 'Ver solicitudes',
        route: '/ticket-list',
        icon: 'file-tray-full-outline',
      });
    }

    if (
      this.user.role === 'analista' ||
      this.user.role === 'administrador'
    ) {
      this.actions.push({
        title: 'Bandeja de tickets',
        description:
          'Consulta solicitudes, revisa sus detalles y gestiona la atención según tus permisos.',
        label: 'Abrir bandeja',
        route: '/ticket-list',
        icon: 'file-tray-full-outline',
      });
    }

    if (this.user.role === 'administrador') {
      this.actions.push({
        title: 'Configuración SLA',
        description:
          'Administra plazos, horarios laborales, excepciones y versiones de configuración.',
        label: 'Administrar SLA',
        route: '/sla-settings',
        icon: 'options-outline',
      });
    }
  }
}
