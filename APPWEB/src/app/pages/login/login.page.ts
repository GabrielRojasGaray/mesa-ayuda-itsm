import { Component } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { NgForm } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthService } from '../../services/auth/auth.service';

@Component({
  selector: 'app-login',
  standalone: false,
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
})
export class LoginPage {
  credentials = {
    email: '',
    password: '',
  };
  showPassword = false;
  isSubmitting = false;
  errorMessage = '';

  constructor(
    private authService: AuthService,
    private router: Router
  ) { }

  showHide(): void {
    this.showPassword = !this.showPassword;
  }

  signIn(form: NgForm): void {
    if (this.isSubmitting) {
      return;
    }
    this.errorMessage = '';
    if (form.invalid) {
      form.control.markAllAsTouched();
      this.errorMessage = 'Ingresa un correo válido y tu contraseña.';
      return;
    }
    if (
      new TextEncoder().encode(this.credentials.password).length > 72
    ) {
      this.errorMessage = 'Correo o contraseña incorrectos.';
      return;
    }
    this.isSubmitting = true;
    this.authService
      .signIn(this.credentials)
      .pipe(
        finalize(() => {
          this.isSubmitting = false;
          this.credentials.password = '';
        })
      )
      .subscribe({
        next: () => {
          this.showPassword = false;

          void this.router
            .navigateByUrl('/home', { replaceUrl: true })
            .then(navigated => {
              if (!navigated) {
                this.errorMessage = 'No se pudo abrir la página de inicio.';
              }
            })
            .catch(() => {
              this.errorMessage = 'No se pudo abrir la página de inicio.';
            });
        },
        error: (error: unknown) => {
          if (error instanceof HttpErrorResponse) {
            switch (error.status) {
              case 0:
                this.errorMessage = 'No se pudo conectar con el servidor.';
                return;

              case 400:
                this.errorMessage = 'Revisa el correo y la contraseña.';
                return;

              case 401:
                this.errorMessage = 'Correo o contraseña incorrectos.';
                return;

              default:
                this.errorMessage =
                  'No se pudo iniciar sesión. Inténtalo nuevamente.';
                return;
            }
          }

          this.errorMessage =
            'La respuesta del servidor no permitió iniciar sesión.';
        },
      });
  }
}