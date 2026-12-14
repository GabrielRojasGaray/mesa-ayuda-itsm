import { AppHeaderComponent } from '../../components/app-header/app-header.component';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { HomePage } from './home.page';
import { HomePageRoutingModule } from './home-routing.module';
import { DashboardComponent } from '../../components/dashboard/dashboard.component';
@NgModule({
  imports: [
    AppHeaderComponent, CommonModule, FormsModule, IonicModule, HomePageRoutingModule, DashboardComponent],
  declarations: [HomePage],
})
export class HomePageModule {}