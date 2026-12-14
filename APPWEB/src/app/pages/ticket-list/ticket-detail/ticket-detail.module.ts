import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { TicketDetailComponent } from './ticket-detail.component';

import { SlaDatePipe } from '../../../pipes/sla-date.pipe';

import { AttachmentPickerComponent } from '../../../components/attachment-picker/attachment-picker.component';
import { AttachmentListComponent } from '../../../components/attachment-list/attachment-list.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    SlaDatePipe,
    AttachmentPickerComponent,
    AttachmentListComponent,
  ],
  declarations: [
    TicketDetailComponent,
  ],
  exports: [
    TicketDetailComponent,
  ],
})
export class TicketDetailModule {}