import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { SlaSettingsPage } from './sla-settings.page';

const routes: Routes = [
  {
    path: '',
    component: SlaSettingsPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class SlaSettingsPageRoutingModule {}
