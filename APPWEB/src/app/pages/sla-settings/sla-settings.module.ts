import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { SlaSettingsPageRoutingModule } from './sla-settings-routing.module';

import { SlaSettingsPage } from './sla-settings.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    SlaSettingsPageRoutingModule
  ],
  declarations: [SlaSettingsPage]
})
export class SlaSettingsPageModule {}
