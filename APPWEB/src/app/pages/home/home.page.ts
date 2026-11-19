import { Component } from '@angular/core';
import { Router } from '@angular/router';

import {
  AuthService,
  AuthUser,
  UserRole,
} from '../../services/auth/auth.service';

@Component({
  selector: 'app-home',
  standalone: false,
  templateUrl: './home.page.html',
  styleUrls: ['./home.page.scss'],
})
export class HomePage {
  user: AuthUser | null = null;

  readonly roleLabels: Record<UserRole, string> = {
    usuario: 'Usuario final',
    analista: 'Analista TI',
    administrador: 'Administrador TI',
  };

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  ionViewWillEnter(): void {
    this.user = this.authService.getUser();
  }

  signOut(): void {
    this.authService.signOut();
    this.user = null;

    void this.router.navigateByUrl('/login', {
      replaceUrl: true,
    });
  }
}