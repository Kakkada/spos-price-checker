import { ChangeDetectorRef, Component, inject } from '@angular/core';
import type { OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  AlertController,
  IonButton,
  IonButtons,
  IonCol,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonRow,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonText,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  checkmarkCircle,
  cloudUploadOutline,
  createOutline,
  createSharp,
  server,
  serverOutline,
  trashOutline,
  trashSharp,
} from 'ionicons/icons';

import { ApiService } from '../../../services/core/api/api.service';
import { UiHelperService } from '../../../services/core/ui/ui-helper.service';
import type { IShopKey } from '../../model';
import { PriceCheckerService } from '../../services/price-checker.service';
import { SessionService } from '../../services/session.service';

@Component({
  selector: 'app-login-setting',
  templateUrl: './login-setting.page.html',
  styleUrls: ['./login-setting.page.scss'],
  imports: [
    FormsModule,
    IonButton,
    IonButtons,
    IonCol,
    IonContent,
    IonHeader,
    IonIcon,
    IonInput,
    IonItem,
    IonLabel,
    IonList,
    IonRow,
    IonSelect,
    IonSelectOption,
    IonSpinner,
    IonText,
    IonToolbar,
  ],
})
export class LoginSettingPage implements OnInit {
  readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
  private readonly alertCtrl = inject(AlertController);
  private readonly ui = inject(UiHelperService);
  private readonly priceCheckerSer = inject(PriceCheckerService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  shop_key = '';
  shop_name = '';
  branch_name = '';
  branch_id = 0;

  isValid = false;
  isBusy = false;
  isShopKeyFocused = false;
  showServerSelection = false;
  pin = '';
  showShopKeyInput = false;

  constructor() {
    addIcons({
      checkmarkCircle,
      cloudUploadOutline,
      createOutline,
      createSharp,
      server,
      serverOutline,
      trashOutline,
      trashSharp,
    });
  }

  async ngOnInit(): Promise<void> {
    await this.session.ensureLoaded();

    if (this.session.shop_key && this.session.branch_key) {
      this.shop_key = `${this.session.shop_key}-${this.session.branch_key}`;
      this.shop_name = this.session.shop_title || '';
      this.branch_name = this.session.branch_title || '';
      this.branch_id = this.session.selected_branch_id || 0;
      this.isValid = true;
    } else if (this.session.shops.length > 0) {
      const last = this.session.shops[this.session.shops.length - 1];
      this.shop_key = `${last.shop_key}-${last.branch_key || '1'}`;
      this.shop_name = last.shop_title || last.shop_key;
      this.branch_name = last.branch_title || last.branch_key || '';
      this.branch_id = last.branch_id || 0;
      this.isValid = true;
    }
    this.cdr.markForCheck();
  }

  switchServer(): void {
    this.api.getServer(this.session.server_type, this.session.custom_server);
    void this.session.save();
    void this.check_shop(true);
  }

  setUrl(): void {
    this.api.getServer(this.session.server_type, this.session.custom_server);
    void this.session.save();
  }

  async selectShop_Click(s: IShopKey): Promise<void> {
    this.shop_key = `${s.shop_key}-${s.branch_key || '1'}`;
    this.shop_name = s.shop_title || '';
    this.branch_name = s.branch_title || '';
    this.isValid = true;
    await this.launchPriceChecker_Click();
  }

  async launchPriceChecker_Click(): Promise<void> {
    if (this.session.server_type) {
      this.api.getServer(this.session.server_type, this.session.custom_server);
    }

    if (
      !this.session.server_type ||
      (this.session.server_type === 'custom' && !this.session.custom_server?.trim()) ||
      !this.api.baseURL?.trim()
    ) {
      await this.ui.alert('Server Required', 'Please configure the server first.');
      return;
    }

    const currentKey =
      this.shop_key?.trim() ||
      (this.session.shop_key && this.session.branch_key
        ? `${this.session.shop_key}-${this.session.branch_key}`
        : this.session.shop_key || '');

    if (!currentKey) {
      await this.ui.alert('Required', 'Please enter a PIN or Shop Key first.');
      return;
    }

    await this.ui.showLoading('Connecting...');
    try {
      const ok = await this.priceCheckerSer.connectShopKey(currentKey, !this.showServerSelection);
      await this.ui.hideLoading();

      if (ok) {
        try {
          if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
            await document.documentElement.requestFullscreen().catch(() => undefined);
          }
        } catch {
          // ignore fullscreen errors
        }
        await this.router.navigate(['/price-checker'], { replaceUrl: true });
      } else {
        await this.ui.alert('Error', 'Shop Key not found or invalid branch. Please verify.');
      }
    } catch (e: unknown) {
      await this.ui.hideLoading();
      await this.ui.alertError(e);
    }
  }

  async check_shop(isFromChangeServer = false): Promise<void> {
    if (!this.isShopKeyFocused && !isFromChangeServer) {
      return;
    }

    this.isValid = false;
    const trimmed = this.shop_key.trim();
    if (!trimmed) return;

    const parts = trimmed.split('-');
    if (parts.length < 2) return;

    const sKey = parts[0].trim();
    const bKey = parts.slice(1).join('-').trim();
    if (!sKey || !bKey) return;

    this.isBusy = true;
    this.cdr.markForCheck();
    try {
      const res = await this.session.checkShopKey(sKey, bKey, !this.showServerSelection);
      if (res !== false && res?.branch) {
        this.shop_name = res.title || sKey;
        this.branch_id = Number(res.branch.id);
        this.branch_name = res.branch.title || bKey;
        this.isValid = true;
        this.session.device.is_approve = false;
      } else {
        this.shop_name = 'Shop is not found!';
        this.branch_name = 'Unknown';
      }
    } finally {
      this.isBusy = false;
      this.cdr.markForCheck();
    }
  }

  async deviceRequest_Click(): Promise<void> {
    if (!this.isValid || !this.session.device.title.trim() || this.session.device_is_waitingForApprove) {
      return;
    }

    this.session.device_is_waitingForApprove = true;
    this.cdr.markForCheck();
    try {
      const ok = await this.session.deviceRegister(this.branch_id);
      if (ok) {
        await this.launchPriceChecker_Click();
      } else {
        await this.ui.alert('Device Request', 'Device request was not approved. Please try again.');
      }
    } finally {
      this.session.device_is_waitingForApprove = false;
      this.cdr.markForCheck();
    }
  }

  async removeShop_Click(shop: IShopKey): Promise<void> {
    const idx = this.session.shops.indexOf(shop);
    if (idx >= 0) {
      this.session.shops.splice(idx, 1);
      await this.session.save();
      this.cdr.markForCheck();
    }
  }

  async showServer(): Promise<void> {
    const dialog = await this.alertCtrl.create({
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel',
        },
        {
          text: 'OK',
          handler: (data: { password?: string }) => {
            if (data?.password === 'SMARTPOS') {
              this.showServerSelection = true;
              this.cdr.markForCheck();
            }
          },
        },
      ],
      inputs: [
        {
          placeholder: 'Password',
          type: 'password',
          name: 'password',
        },
      ],
      backdropDismiss: false,
    });
    await dialog.present();
  }

  async get_shop_by_pin(): Promise<void> {
    const pin = this.pin.trim();
    if (pin.length < 4) return;

    this.isBusy = true;
    this.cdr.markForCheck();
    try {
      const res = await this.session.get_shop_by_pin(pin);
      if (res?.shop_key) {
        this.shop_key = res.shop_key;
        await this.check_shop(true);
        if (this.isValid) {
          this.pin = '';
          await this.launchPriceChecker_Click();
        }
      }
    } catch (e: unknown) {
      await this.ui.alertError(e);
      this.pin = '';
    } finally {
      this.isBusy = false;
      this.cdr.markForCheck();
    }
  }
}
