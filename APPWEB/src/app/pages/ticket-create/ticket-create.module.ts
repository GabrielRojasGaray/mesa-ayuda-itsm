import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { TicketCreatePageRoutingModule } from './ticket-create-routing.module';

import { TicketCreatePage } from './ticket-create.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    TicketCreatePageRoutingModule
  ],
  declarations: [TicketCreatePage]
})
export class TicketCreatePageModule {}
