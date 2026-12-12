import { NgModule } from '@angular/core';
import {
  PreloadAllModules,
  RouterModule,
  Routes,
} from '@angular/router';

import { authGuard } from './guards/auth.guard';

const routes: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full',
  },
  {
    path: 'login',
    loadChildren: () =>
      import('./pages/login/login.module').then(
        m => m.LoginPageModule
      ),
  },
  {
    path: 'home',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./pages/home/home.module').then(
        m => m.HomePageModule
      ),
  },
  {
    path: 'ticket-create',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./pages/ticket-create/ticket-create.module').then(
        m => m.TicketCreatePageModule
      ),
  },
  {
    path: 'ticket-list',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./pages/ticket-list/ticket-list.module').then(
        m => m.TicketListPageModule
      ),
  },
  {
    path: 'sla-settings',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./pages/sla-settings/sla-settings.module').then(
        m => m.SlaSettingsPageModule
      ),
  },
  {
    path: '**',
    redirectTo: 'login',
  },


];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, {
      preloadingStrategy: PreloadAllModules,
    }),
  ],
  exports: [RouterModule],
})
export class AppRoutingModule { }