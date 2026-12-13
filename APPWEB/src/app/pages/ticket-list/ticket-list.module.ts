import { AppHeaderComponent } from '../../components/app-header/app-header.component';
import { AttachmentPickerComponent } from '../../components/attachment-picker/attachment-picker.component';
import { AttachmentListComponent } from '../../components/attachment-list/attachment-list.component';

import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { TicketListPageRoutingModule } from './ticket-list-routing.module';

import { TicketListPage } from './ticket-list.page';
import { TicketDetailComponent } from './ticket-detail/ticket-detail.component';
import { SlaDatePipe } from '../../pipes/sla-date.pipe';

@NgModule({
  imports: [
    AppHeaderComponent,
    AttachmentPickerComponent,
    AttachmentListComponent,
    CommonModule,
    FormsModule,
    IonicModule,
    TicketListPageRoutingModule,
    SlaDatePipe
  ],
  declarations: [TicketListPage, TicketDetailComponent]
})
export class TicketListPageModule { }