import { ChangeDetectorRef, Component, EventEmitter, Input, Output, ViewChild, inject } from '@angular/core';
import type { OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonModal,
  IonSelect,
  IonSelectOption,
  IonToolbar,
} from '@ionic/angular';
import { Html5Qrcode } from 'html5-qrcode';
import type { CameraDevice } from 'html5-qrcode';
import { addIcons } from 'ionicons';
import { arrowBackOutline, chevronBack, scanOutline, scanSharp } from 'ionicons/icons';

import { StorageService } from '../../services/core/storage/storage.service';
import { UiHelperService } from '../../services/core/ui/ui-helper.service';

@Component({
  selector: 'app-scanner',
  templateUrl: './scanner.component.html',
  styleUrls: ['./scanner.component.scss'],
  imports: [
    FormsModule,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonModal,
    IonSelect,
    IonSelectOption,
    IonToolbar,
  ],
})
export class ScannerComponent implements OnInit, OnDestroy {
  private readonly ui = inject(UiHelperService);
  private readonly storageSer = inject(StorageService);
  private readonly cdr = inject(ChangeDetectorRef);

  @Input() scanMode: 'single' | 'multiple' = 'single';
  @Input() delay = 1500;
  @Output() scanResult = new EventEmitter<string>();

  @ViewChild('scanner_modal') scanner_modal?: IonModal;

  isOpenModal = false;
  cameraDevices: CameraDevice[] = [];
  selectedCameraId = '';

  html5ScanAreaId = 'html5-qrcode-wrapper';
  private readonly _storageKey = 'scanner_camera_id';
  private html5Scanner: Html5Qrcode | null = null;
  private isScanning = false;
  private hasDecoded = false;

  constructor() {
    addIcons({ arrowBackOutline, chevronBack, scanOutline, scanSharp });
  }

  ngOnInit(): void {
    this.html5ScanAreaId = `html5-qrcode-wrapper_${Date.now()}`;
    void this.storageSer.get<string>(this._storageKey).then((res) => {
      if (res) {
        this.selectedCameraId = res;
        this.cdr.markForCheck();
      }
    });
  }

  ngOnDestroy(): void {
    void this.stopScanner();
  }

  private async stopScanner(): Promise<void> {
    if (this.html5Scanner && this.isScanning) {
      try {
        await this.html5Scanner.stop();
      } catch {
        // ignore stop errors
      }
    }
    this.isScanning = false;
  }

  private waitForContainer(maxWaitMs = 1500): Promise<HTMLElement | null> {
    return new Promise((resolve) => {
      const start = Date.now();
      const check = () => {
        const el = document.getElementById(this.html5ScanAreaId);
        if (el) {
          resolve(el);
          return;
        }
        if (Date.now() - start >= maxWaitMs) {
          resolve(null);
          return;
        }
        requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });
  }

  async scan_Click(): Promise<void> {
    this.isOpenModal = true;
    this.hasDecoded = false;
    this.cdr.markForCheck();

    try {
      this.cameraDevices = await Html5Qrcode.getCameras();
      if (this.cameraDevices.length === 0) {
        await this.cancel_Click();
        await this.ui.alert('No Camera', 'Can not find any cameras.');
        return;
      }

      if (!this.cameraDevices.some((c) => c.id === this.selectedCameraId)) {
        this.selectedCameraId = this.cameraDevices[0].id;
      }
      this.cdr.markForCheck();

      const container = await this.waitForContainer();
      if (!container || !this.isOpenModal) {
        return;
      }

      if (!this.html5Scanner) {
        this.html5Scanner = new Html5Qrcode(this.html5ScanAreaId);
      }

      await this.html5Scanner.start(
        this.selectedCameraId,
        {
          fps: 10,
          qrbox: () => {
            const el = document.getElementById(this.html5ScanAreaId);
            const width = el?.clientWidth || 300;
            const boxSize = Math.max(240, Math.min(width * 0.7, 360));
            return {
              width: boxSize,
              height: boxSize * 0.8,
            };
          },
        },
        (decodedText) => {
          if (this.scanMode === 'single') {
            if (this.hasDecoded) return;
            this.hasDecoded = true;
            this.scanResult.emit(decodedText);
            void this.cancel_Click();
          } else {
            this.scanResult.emit(decodedText);
            if (this.delay > 0 && this.html5Scanner) {
              this.html5Scanner.pause();
              window.setTimeout(() => {
                this.html5Scanner?.resume();
              }, this.delay);
            }
          }
        },
        () => undefined,
      );
      this.isScanning = true;
    } catch (e: unknown) {
      await this.cancel_Click();
      await this.ui.alertError(e);
    }
  }

  async cancel_Click(): Promise<void> {
    await this.stopScanner();
    this.isOpenModal = false;
    this.cdr.markForCheck();
    await this.scanner_modal?.dismiss().catch(() => undefined);
    if (this.selectedCameraId) {
      await this.storageSer.save(this._storageKey, this.selectedCameraId);
    }
  }

  async camera_Change(): Promise<void> {
    await this.stopScanner();
    void this.scan_Click();
  }
}
