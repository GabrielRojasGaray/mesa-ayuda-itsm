import {
    Component,
    Input,
    OnChanges,
    OnDestroy,
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';

import {
    Subscription,
    finalize,
} from 'rxjs';

import {
    TicketAttachment,
    TicketService,
} from '../../services/ticket/ticket.service';

@Component({
    selector: 'app-attachment-list',
    templateUrl: './attachment-list.component.html',
    styleUrls: ['./attachment-list.component.scss'],
    standalone: true,
    imports: [
        CommonModule,
        IonicModule,
    ],
})
export class AttachmentListComponent
    implements OnChanges, OnDestroy {

    @Input() files: TicketAttachment[] = [];
    @Input() internal = false;

    loadingId: string | null = null;
    errorMessage = '';

    previewUrl: string | null = null;
    previewFile: TicketAttachment | null = null;

    private request?: Subscription;

    constructor(
        private ticketService: TicketService
    ) { }

    ngOnChanges(): void {

        if (
            this.previewFile &&
            !this.files.some(
                file => file.id === this.previewFile?.id
            )
        ) {
            this.closePreview();
        }

        if (
            this.loadingId &&
            !this.files.some(
                file => file.id === this.loadingId
            )
        ) {
            this.request?.unsubscribe();
        }
    }

    ngOnDestroy(): void {
        this.request?.unsubscribe();
        this.closePreview();
    }

    /* Identificar archivos de imagen */

    isImage(file: TicketAttachment): boolean {

        return [
            'image/jpeg',
            'image/png',
            'image/webp',
        ].includes(file.mimeType);
    }

    /* Obtener extensión del archivo */

    getExtension(file: TicketAttachment): string {

        return file.originalName
            .split('.')
            .pop()
            ?.toUpperCase() ?? '';
    }

    /* Formatear tamaño del archivo */

    formatSize(bytes: number): string {

        if (bytes < 1024) {
            return `${bytes} B`;
        }

        if (bytes < 1024 * 1024) {
            return `${(bytes / 1024).toFixed(1)} KB`;
        }

        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }

    /* Previsualizar imagen */

    preview(file: TicketAttachment): void {

        if (!this.isImage(file) || this.loadingId) {
            return;
        }

        if (this.previewFile?.id === file.id) {
            this.closePreview();
            return;
        }

        this.closePreview();

        this.loadFile(file, 'preview');
    }

    /* Descargar archivo */

    download(file: TicketAttachment): void {

        if (this.loadingId) {
            return;
        }

        this.loadFile(file, 'download');
    }

    /* Obtener archivo desde la API */

    private loadFile(
        file: TicketAttachment,
        action: 'preview' | 'download'
    ): void {

        this.loadingId = file.id;
        this.errorMessage = '';

        this.request = this.ticketService
            .downloadAttachment(
                file.ticketId,
                file.id
            )
            .pipe(
                finalize(() => {
                    this.loadingId = null;
                })
            )
            .subscribe({
                next: blob => {

                    if (!blob || blob.size === 0) {
                        this.errorMessage =
                            'El archivo recibido está vacío.';
                        return;
                    }

                    if (action === 'preview') {

                        if (
                            !this.isImage(file) ||
                            blob.type !== file.mimeType
                        ) {
                            this.errorMessage =
                                'No se puede previsualizar esta imagen.';
                            return;
                        }

                        this.previewFile = file;
                        this.previewUrl = URL.createObjectURL(blob);

                        return;
                    }

                    this.saveFile(blob, file.originalName);
                },

                error: error => {

                    if (error.status === 401) {
                        this.errorMessage =
                            'Tu sesión ha vencido. Inicia sesión nuevamente.';
                        return;
                    }

                    if (error.status === 403 || error.status === 404) {
                        this.errorMessage =
                            'El archivo no se encuentra disponible.';
                        return;
                    }

                    this.errorMessage =
                        'No se pudo obtener el archivo. Inténtalo nuevamente.';
                },
            });
    }

    /* Guardar archivo en el dispositivo */

    private saveFile(
        blob: Blob,
        originalName: string
    ): void {

        const url = URL.createObjectURL(blob);

        const link = document.createElement('a');

        link.href = url;
        link.download = originalName;

        document.body.appendChild(link);

        link.click();
        link.remove();

        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);
    }

    /* Cerrar previsualización */

    closePreview(): void {

        if (this.previewUrl) {
            URL.revokeObjectURL(this.previewUrl);
        }

        this.previewUrl = null;
        this.previewFile = null;
    }

    /* Controlar errores de previsualización */

    previewError(): void {

        this.closePreview();

        this.errorMessage =
            'No se pudo mostrar la imagen. Puedes intentar descargarla.';
    }

    trackAttachment(
        index: number,
        file: TicketAttachment
    ): string {
        return file.id;
    }
}