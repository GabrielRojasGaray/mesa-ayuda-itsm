import { AppHeaderComponent } from '../../components/app-header/app-header.component';
import { AttachmentPickerComponent } from '../../components/attachment-picker/attachment-picker.component';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { TicketCreatePageRoutingModule } from './ticket-create-routing.module';

import { TicketCreatePage } from './ticket-create.page';

@NgModule({
  imports: [
    AppHeaderComponent,
    AttachmentPickerComponent,
    CommonModule,
    FormsModule,
    IonicModule,
    TicketCreatePageRoutingModule
  ],
  declarations: [TicketCreatePage]
})
export class TicketCreatePageModule { }
