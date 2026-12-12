import { Component } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { homeOutline, logOutOutline } from 'ionicons/icons';
import { AuthService } from '../../services/auth/auth.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [IonicModule, RouterModule],
  templateUrl: './app-header.component.html',
  styleUrls: ['./app-header.component.scss'],
})
export class AppHeaderComponent {
  constructor(private auth: AuthService, private router: Router) {
    addIcons({ homeOutline, logOutOutline });
  }

  signOut(): void {
    this.auth.signOut();
    void this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
