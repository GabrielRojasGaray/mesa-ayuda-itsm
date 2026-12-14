import { AppHeaderComponent } from '../../components/app-header/app-header.component';
import { TicketDetailModule } from './ticket-detail/ticket-detail.module';

import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { TicketListPageRoutingModule } from './ticket-list-routing.module';

import { TicketListPage } from './ticket-list.page';
import { SlaDatePipe } from '../../pipes/sla-date.pipe';

@NgModule({
  imports: [
    AppHeaderComponent,
    TicketDetailModule,
    CommonModule,
    FormsModule,
    IonicModule,
    TicketListPageRoutingModule,
    SlaDatePipe,
  ],
  declarations: [
    TicketListPage,
  ],
})
export class TicketListPageModule {}