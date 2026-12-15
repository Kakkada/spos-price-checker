import { Injectable, inject } from '@angular/core';

import { ApiService } from '../../services/core/api/api.service';
import type { ServerType } from '../../services/core/api/api.service';
import { StorageService } from '../../services/core/storage/storage.service';
import type { IShopKey } from '../model';

interface StoredSession {
  shop_key: string;
  branch_key: string;
  shop_title: string;
  branch_title: string;
  selected_branch_id: number;
  server_type: ServerType;
  custom_server: string;
  shops: IShopKey[];
  device_key: string;
  device_title: string;
}

export interface CheckShopKeyResponse {
  title?: string;
  branch?: {
    id: number | string;
    title?: string;
  };
}

export interface ShopByPinResponse {
  shop_key: string;
  session_uuid: string;
}

const SESSION_STORAGE_KEY = 'session:price_checker';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly api = inject(ApiService);
  private readonly storageSer = inject(StorageService);

  shop_key = '';
  branch_key = '';
  shop_title = '';
  branch_title = '';
  selected_branch_id = 0;
  server_type: ServerType = 'cam-server';
  custom_server = '';
  shops: IShopKey[] = [];
  device_key = '';
  device_title = '';
  device = { title: '', is_approve: false };
  device_is_waitingForApprove = false;

  private readonly DEVICE_ID_KEY = 'spos:device_uuid';
  private loaded = false;

  get isConnected(): boolean {
    return Boolean(this.shop_key && this.branch_key);
  }

  async ensureLoaded(): Promise<void> {
    if (!this.loaded) {
      await this.get();
    }
  }

  async get(): Promise<void> {
    const saved = await this.storageSer.get<Partial<StoredSession>>(SESSION_STORAGE_KEY);
    if (saved) {
      this.shop_key = saved.shop_key ?? '';
      this.branch_key = saved.branch_key ?? '';
      this.shop_title = saved.shop_title ?? '';
      this.branch_title = saved.branch_title ?? '';
      this.selected_branch_id = Number(saved.selected_branch_id ?? 0);
      this.server_type = saved.server_type ?? 'cam-server';
      this.custom_server = saved.custom_server ?? '';
      this.shops = Array.isArray(saved.shops) ? saved.shops : [];
      this.device_key = saved.device_key ?? '';
      this.device_title = saved.device_title ?? '';
      this.device.title = this.device_title;
    }
    this.api.getServer(this.server_type, this.custom_server);
    this.api.shop_key = this.shop_key;
    this.loaded = true;
  }

  async save(): Promise<void> {
    const data: StoredSession = {
      shop_key: this.shop_key,
      branch_key: this.branch_key,
      shop_title: this.shop_title,
      branch_title: this.branch_title,
      selected_branch_id: this.selected_branch_id,
      server_type: this.server_type,
      custom_server: this.custom_server,
      shops: this.shops,
      device_key: this.device_key,
      device_title: this.device.title || this.device_title,
    };
    await this.storageSer.save(SESSION_STORAGE_KEY, data);
    this.loaded = true;
  }

  async clearActiveShop(): Promise<void> {
    this.shop_key = '';
    this.branch_key = '';
    this.shop_title = '';
    this.branch_title = '';
    this.selected_branch_id = 0;
    this.api.shop_key = '';
    await this.save();
  }

  async checkShopKey(
    shopKey: string,
    branchKey: string,
    tryToSwitchServer: boolean,
  ): Promise<CheckShopKeyResponse | false> {
    const fnCheckShopKey = async (): Promise<CheckShopKeyResponse | false> => {
      try {
        this.api.shop_key = shopKey;
        return await this.api.post<CheckShopKeyResponse | false>('system.master_database/checkShopKey', [
          shopKey,
          branchKey,
        ]);
      } catch {
        return false;
      }
    };

    let attempts = 2;
    while (attempts > 0) {
      attempts--;
      const res = await fnCheckShopKey();
      if (res !== false && res?.branch) {
        return res;
      }

      if (!tryToSwitchServer) break;

      if (this.server_type === 'g-server') {
        this.server_type = 'cam-server';
        this.api.getServer(this.server_type, this.custom_server);
      } else if (this.server_type === 'cam-server') {
        this.server_type = 'g-server';
        this.api.getServer(this.server_type, this.custom_server);
      } else {
        break;
      }
    }

    return false;
  }

  async get_shop_by_pin(pin: string): Promise<ShopByPinResponse> {
    const server_id = Number(pin.substring(0, pin.length - 3));
    if (server_id <= 4) {
      this.server_type = 'cam-server';
    } else if (server_id <= 7) {
      this.server_type = 'g-server';
    } else if (server_id === 8) {
      this.server_type = 'test-server';
    } else {
      this.server_type = 'custom';
    }
    this.api.getServer(this.server_type, this.custom_server);
    return this.api.post<ShopByPinResponse>('system.device_authentication/get_shop_by_pin', [pin]);
  }

  async getOrCreateDeviceUuid(): Promise<string> {
    const existing = await this.storageSer.get<string>(this.DEVICE_ID_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `pc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    await this.storageSer.save(this.DEVICE_ID_KEY, generated);
    return generated;
  }

  async deviceRegister(branchId: number, sessionUuid?: string): Promise<boolean> {
    const info = {
      uuid: await this.getOrCreateDeviceUuid(),
      platform: 'web',
      operatingSystem: navigator.platform || 'web',
      userAgent: navigator.userAgent,
    };
    const title = this.device.title.trim() || 'Price Checker';
    this.device_title = title;
    try {
      const params: unknown[] =
        sessionUuid !== undefined ? [title, info, branchId, 3, sessionUuid] : [title, info, branchId, 3];
      const res = await this.api.post<string | null>('system.device/register_new', params, 60);
      if (res != null) {
        this.device.is_approve = true;
        this.device_key = typeof res === 'string' ? res : String(res);
        return true;
      }
      this.device.is_approve = false;
      return false;
    } catch {
      this.device.is_approve = false;
      return false;
    }
  }
}
