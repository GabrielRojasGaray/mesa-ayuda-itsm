import {
    Component,
    EventEmitter,
    Input,
    Output,
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';

@Component({
    selector: 'app-attachment-picker',
    templateUrl: './attachment-picker.component.html',
    styleUrls: ['./attachment-picker.component.scss'],
    standalone: true,
    imports: [
        CommonModule,
        IonicModule,
    ],
})
export class AttachmentPickerComponent {

    @Input() files: File[] = [];
    @Input() disabled = false;
    @Input() internal = false;

    @Output() filesChange = new EventEmitter<File[]>();

    readonly maxFiles = 5;
    readonly maxFileSize = 5 * 1024 * 1024;

    readonly acceptedTypes =
        '.jpg,.jpeg,.png,.webp,.pdf';

    private readonly allowedExtensions = [
        'jpg',
        'jpeg',
        'png',
        'webp',
        'pdf',
    ];

    errorMessage = '';

    selectFiles(event: Event): void {

        const input = event.target as HTMLInputElement;

        if (this.disabled || !input.files) {
            return;
        }

        const selectedFiles = Array.from(input.files);

        input.value = '';
        this.errorMessage = '';

        if (!selectedFiles.length) {
            return;
        }

        if (
            this.files.length + selectedFiles.length >
            this.maxFiles
        ) {
            this.errorMessage =
                `Puedes adjuntar hasta ${this.maxFiles} archivos.`;
            return;
        }

        const updatedFiles = [...this.files];

        for (const file of selectedFiles) {

            const extension = file.name
                .split('.')
                .pop()
                ?.toLowerCase();

            if (
                !file.name.includes('.') ||
                !extension ||
                !this.allowedExtensions.includes(extension)
            ) {
                this.errorMessage =
                    `El archivo "${file.name}" tiene un formato no permitido.`;
                return;
            }

            if (file.size === 0) {
                this.errorMessage =
                    `El archivo "${file.name}" está vacío.`;
                return;
            }

            if (file.size > this.maxFileSize) {
                this.errorMessage =
                    `El archivo "${file.name}" supera los 5 MB permitidos.`;
                return;
            }

            if (file.name.length > 255) {
                this.errorMessage =
                    'El nombre del archivo supera los 255 caracteres.';
                return;
            }

            const duplicated = updatedFiles.some(
                current =>
                    current.name === file.name &&
                    current.size === file.size &&
                    current.lastModified === file.lastModified
            );

            if (duplicated) {
                this.errorMessage =
                    `El archivo "${file.name}" ya fue seleccionado.`;
                return;
            }

            updatedFiles.push(file);
        }

        this.filesChange.emit(updatedFiles);
    }

    removeFile(index: number): void {

        if (this.disabled) {
            return;
        }

        this.errorMessage = '';

        this.filesChange.emit(
            this.files.filter((_, position) => position !== index)
        );
    }

    formatSize(bytes: number): string {

        if (bytes < 1024) {
            return `${bytes} B`;
        }

        if (bytes < 1024 * 1024) {
            return `${(bytes / 1024).toFixed(1)} KB`;
        }

        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }

    getExtension(file: File): string {
        return file.name.split('.').pop()?.toUpperCase() ?? '';
    }

    trackFile(
        index: number,
        file: File
    ): File {
        return file;
    }
}