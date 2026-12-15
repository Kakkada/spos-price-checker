import { Injectable, inject } from '@angular/core';
import { AlertController, LoadingController, ToastController } from '@ionic/angular';

@Injectable({ providedIn: 'root' })
export class UiHelperService {
  private readonly toastCtrl = inject(ToastController);
  private readonly alertCtrl = inject(AlertController);
  private readonly loadingCtrl = inject(LoadingController);

  private activeLoading: HTMLIonLoadingElement | null = null;

  async showToast(message: string, duration = 2500): Promise<void> {
    const toast = await this.toastCtrl.create({ message, duration, position: 'bottom' });
    await toast.present();
  }

  async alert(header: string, message: string): Promise<void> {
    const alert = await this.alertCtrl.create({ header, message, buttons: ['OK'] });
    await alert.present();
  }

  async alertError(e: unknown): Promise<void> {
    const err = e as { error?: { message?: string }; message?: string };
    const msg = err?.error?.message || err?.message || 'An unexpected error occurred.';
    await this.alert('Error', msg);
  }

  async showLoading(message = 'Please wait...'): Promise<void> {
    await this.hideLoading();
    this.activeLoading = await this.loadingCtrl.create({ message });
    await this.activeLoading.present();
  }

  async hideLoading(): Promise<void> {
    if (this.activeLoading) {
      await this.activeLoading.dismiss().catch(() => undefined);
      this.activeLoading = null;
    }
  }
}
