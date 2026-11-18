import { Component } from '@angular/core';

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

  showHide(): void {
    this.showPassword = !this.showPassword;
  }
}