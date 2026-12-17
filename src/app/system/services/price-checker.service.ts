import { Injectable, inject } from '@angular/core';

import { ApiService } from '../../services/core/api/api.service';
import { StorageService } from '../../services/core/storage/storage.service';
import { ImageService } from '../../services/share/image.service';
import type { IPriceCheckerConfig, IPriceCheckerItem, IPriceCheckerSlide, IShopKey } from '../model';

import { SessionService } from './session.service';

interface ServerSlide {
  id: number;
  portrait_id?: number;
  has_image?: number | boolean;
  has_portrait_image?: number | boolean;
  title?: string;
  subtitle?: string;
  is_active?: number | boolean;
}

interface ServerConfigResponse {
  slide_duration?: number;
  item_info_duration?: number;
  theme?: 'light' | 'dark';
  display_type?: 'portrait' | 'landscape';
  display_mode?: 'auto' | 'portrait' | 'landscape';
  slides?: ServerSlide[];
}

interface StoredConfig extends IPriceCheckerConfig {
  shop_key?: string;
  branch_id?: number;
}

interface ItemLastUpdate {
  id: number;
  last_update: string;
}

interface CachedItemImage {
  last_update: string;
  base64: string;
}

const DEFAULT_SLIDES: Record<'landscape' | 'portrait', IPriceCheckerSlide[]> = {
  landscape: [
    {
      id: 1,
      image_base64: '',
      title: 'Welcome to Smart POS',
      subtitle: 'Scan any item barcode to check price & stock.',
      is_active: true,
    },
  ],
  portrait: [
    {
      id: 1,
      image_base64: '',
      title: 'Welcome to Smart POS',
      subtitle: 'Scan any item barcode to check price & stock.',
      is_active: true,
    },
  ],
};

@Injectable({ providedIn: 'root' })
export class PriceCheckerService {
  private readonly storageSer = inject(StorageService);
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly imageSer = inject(ImageService);

  private readonly STORAGE_KEY = 'setting:price_checker';

  getSlideImage(id: number): Promise<Blob> {
    return this.imageSer.getFromDatabase('sys_price_checker_slide', 'image_data', 'image_mime', id);
  }

  getConfigFromServer(branchId = -1, fallbackGlobal = false, deviceUuid = ''): Promise<ServerConfigResponse> {
    const params: unknown[] = fallbackGlobal ? [branchId, true, deviceUuid] : [branchId];
    return this.api.post<ServerConfigResponse>('system.price_checker_manage/getConfig', params);
  }

  async getConfig(branchId?: number): Promise<IPriceCheckerConfig> {
    const bId = branchId !== undefined ? Number(branchId) : Number(this.session.selected_branch_id) || -1;
    const shopKey = this.session.shop_key || '';
    if (shopKey) this.api.shop_key = shopKey;

    const saved = await this.storageSer.get<StoredConfig>(this.STORAGE_KEY);
    const sameScope = saved?.shop_key === shopKey && Number(saved?.branch_id ?? -1) === bId;
    const savedSlides: IPriceCheckerSlide[] = sameScope && Array.isArray(saved?.slides) ? saved.slides : [];
    const fallbackTheme: 'light' | 'dark' = sameScope && saved?.theme === 'dark' ? 'dark' : 'light';
    const fallbackDisplayType: 'landscape' | 'portrait' =
      sameScope && saved?.display_type === 'portrait' ? 'portrait' : 'landscape';
    const fallbackDisplayMode = sameScope ? saved?.display_mode || 'auto' : 'auto';
    const fallbackSlideDur = (sameScope && saved?.slide_duration) || 5;
    const fallbackInfoDur = Math.max(2, (sameScope && saved?.item_info_duration) || 10);

    try {
      const serverConfig = await this.getConfigFromServer(bId, true, await this.session.getOrCreateDeviceUuid());
      if (serverConfig) {
        const theme: 'light' | 'dark' =
          serverConfig.theme === 'dark' ? 'dark' : serverConfig.theme === 'light' ? 'light' : fallbackTheme;
        const display_type: 'landscape' | 'portrait' =
          serverConfig.display_type === 'portrait'
            ? 'portrait'
            : serverConfig.display_type === 'landscape'
              ? 'landscape'
              : fallbackDisplayType;
        const display_mode = serverConfig.display_mode || fallbackDisplayMode;
        const slide_duration = serverConfig.slide_duration || fallbackSlideDur;
        const item_info_duration = Math.max(2, serverConfig.item_info_duration || fallbackInfoDur);
        const serverSlides = Array.isArray(serverConfig.slides) ? serverConfig.slides : [];

        const slides: IPriceCheckerSlide[] = await Promise.all(
          serverSlides.map(async (s) => {
            let image_base64 = '';
            let portrait_image_base64 = '';
            const cachedSlide = savedSlides.find(
              (c) => c.id === s.id && Number(c.portrait_id || 0) === Number(s.portrait_id || 0),
            );
            if (Number(s.has_image) === 1 || s.has_image === true) {
              try {
                const blob = await this.getSlideImage(s.id);
                if (blob && blob.size > 0) image_base64 = await this.imageSer.createBase64(blob);
              } catch {
                image_base64 = cachedSlide?.image_base64 || '';
              }
            }
            if (s.portrait_id && (Number(s.has_portrait_image) === 1 || s.has_portrait_image === true)) {
              try {
                const blob = await this.getSlideImage(s.portrait_id);
                if (blob && blob.size > 0) portrait_image_base64 = await this.imageSer.createBase64(blob);
              } catch {
                portrait_image_base64 = cachedSlide?.portrait_image_base64 || '';
              }
            }
            return {
              id: s.id,
              portrait_id: s.portrait_id || 0,
              image_base64,
              portrait_image_base64,
              title: s.title || '',
              subtitle: s.subtitle || '',
              is_active: Number(s.is_active) === 1 || s.is_active === true,
            };
          }),
        );

        await this.saveConfig({ slide_duration, item_info_duration, theme, display_type, display_mode, slides }, bId);
        return {
          slide_duration,
          item_info_duration,
          theme,
          display_type,
          display_mode,
          slides: slides.length > 0 ? slides : this.getDefaultSlides(display_type),
        };
      }
    } catch {
      // offline fallback
    }

    return {
      slide_duration: fallbackSlideDur,
      item_info_duration: fallbackInfoDur,
      theme: fallbackTheme,
      display_type: fallbackDisplayType,
      display_mode: fallbackDisplayMode,
      slides: savedSlides.length > 0 ? savedSlides : this.getDefaultSlides(fallbackDisplayType),
    };
  }

  async saveConfig(config: IPriceCheckerConfig, branchId: number): Promise<void> {
    const saved = config.theme ? null : await this.storageSer.get<StoredConfig>(this.STORAGE_KEY);
    await this.storageSer.save(this.STORAGE_KEY, {
      ...config,
      shop_key: this.session.shop_key || '',
      branch_id: branchId,
      theme: config.theme ?? saved?.theme ?? 'light',
      display_type: config.display_type ?? saved?.display_type ?? 'landscape',
    });
  }

  getDefaultSlides(displayType: 'portrait' | 'landscape' = 'landscape'): IPriceCheckerSlide[] {
    return DEFAULT_SLIDES[displayType].map((slide) => ({ ...slide }));
  }

  private async getItemImage(itemId: number): Promise<string> {
    const cacheKey = `item_image_${this.session.shop_key}_${itemId}`;
    try {
      const updates = await this.api.post<ItemLastUpdate[]>('item.item/get_last_update', [[itemId]]);
      const meta = Array.isArray(updates) ? updates.find((u) => u.id === itemId) : undefined;
      const cached = await this.storageSer.get<CachedItemImage>(cacheKey);

      if (cached && meta && cached.last_update === meta.last_update && cached.base64) {
        return cached.base64;
      }

      const blob = await this.imageSer.getFromDatabase('tbl_item', 'item_image', 'image_mime', itemId);
      if (blob && blob.size > 0) {
        const base64 = await this.imageSer.createBase64(blob);
        if (meta) {
          await this.storageSer.save(cacheKey, { last_update: meta.last_update, base64 });
        }
        return base64;
      }
      return cached?.base64 || '';
    } catch {
      const cached = await this.storageSer.get<CachedItemImage>(cacheKey);
      return cached?.base64 || '';
    }
  }

  async lookupItem(barcode: string, branchId?: number): Promise<IPriceCheckerItem | null> {
    const code = barcode?.trim();
    if (!code) return null;
    const bId = branchId || this.session.selected_branch_id || -1;
    try {
      const res = await this.api.post<IPriceCheckerItem | null>('item.price_checker/lookup', [code, bId]);
      if (res && res.id) {
        res.price = Number(res.price ?? 0);
        res.stock = Number(res.stock ?? 0);
        if (res.regular_price !== undefined) res.regular_price = Number(res.regular_price);
        if (res.discount_amount !== undefined) res.discount_amount = Number(res.discount_amount);
        if (res.discount_percent !== undefined) res.discount_percent = Number(res.discount_percent);
        res.image_base64 = await this.getItemImage(res.id);
        res.item_desc = res.item_desc || '';
      }
      return res || null;
    } catch (e) {
      console.warn('Price checker lookup failed:', e);
      return null;
    }
  }

  async connectShopKey(rawInput: string, trySwitchServer = true): Promise<boolean> {
    const trimmed = rawInput?.trim();
    if (!trimmed) return false;

    let sKey = trimmed;
    let bKey = '1';
    if (trimmed.includes('-')) {
      const parts = trimmed.split('-');
      sKey = parts[0].trim();
      bKey = parts.slice(1).join('-').trim();
    } else {
      const match = (this.session.shops || []).find(
        (s) =>
          s.shop_key?.toLowerCase() === trimmed.toLowerCase() || s.shop_title?.toLowerCase() === trimmed.toLowerCase(),
      );
      if (match) {
        sKey = match.shop_key;
        bKey = match.branch_key || '1';
      }
    }

    if (!sKey || !bKey) return false;

    const prevApiShopKey = this.api.shop_key;
    const res = await this.session.checkShopKey(sKey, bKey, trySwitchServer);
    if (res !== false && res?.branch) {
      this.session.shop_key = sKey;
      this.session.branch_key = bKey;
      this.session.shop_title = res.title || sKey;
      this.session.branch_title = res.branch.title || bKey;
      this.session.selected_branch_id = Number(res.branch.id);
      this.api.shop_key = sKey;
      this.session.shops = this.session.shops || [];

      const idx = this.session.shops.findIndex(
        (s) => s.shop_key?.toLowerCase() === sKey.toLowerCase() && s.branch_key === bKey,
      );
      const existing = idx >= 0 ? this.session.shops[idx] : undefined;
      const obj: IShopKey = {
        ...existing,
        shop_key: sKey,
        shop_title: this.session.shop_title,
        branch_key: bKey,
        branch_title: this.session.branch_title,
        branch_id: Number(res.branch.id),
        device_title: existing?.device_title || this.session.device_title || '',
        device_key: existing?.device_key || this.session.device_key || '',
      };
      if (idx >= 0) {
        this.session.shops[idx] = obj;
      } else {
        this.session.shops.push(obj);
      }
      await this.session.save();
      void this.registerDevice(Number(res.branch.id));
      return true;
    }

    this.api.shop_key = prevApiShopKey;
    return false;
  }

  async registerDevice(branchId?: number): Promise<void> {
    const bId = Number(branchId || this.session.selected_branch_id);
    if (!this.session.shop_key || bId <= 0) return;
    this.api.shop_key = this.session.shop_key;
    await this.session.deviceRegister(bId);
  }

  async verifyUser(username: string, pass: string): Promise<boolean> {
    if (!this.session.shop_key || !username?.trim() || !pass) {
      return false;
    }
    this.api.shop_key = this.session.shop_key;
    const res = await this.api.post<{ id?: number } | null>('system.user/login', [
      '',
      false,
      this.session.shop_key,
      username,
      pass,
      this.session.selected_branch_id || 0,
    ]);
    return res != null && res.id != null;
  }
}
