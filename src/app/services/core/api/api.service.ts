import { Injectable, inject } from '@angular/core';

import { ApiHelperService } from './api-helper.service';

export type ServerType = 'g-server' | 'cam-server' | 'test-server' | 'custom';

@Injectable({ providedIn: 'root' })
export class ApiService {
  readonly apiHelper = inject(ApiHelperService);

  shop_key = '';
  baseURL = 'https://api.smartposkh.com/index.php/';
  timezone_offset = '+07:00';
  login_user_id = 0;
  filter_date_by = false;

  getServer(serverType: ServerType, customUrl = ''): void {
    if (serverType === 'g-server') {
      this.baseURL = 'https://smartpos-cloud-api-94356958221.asia-east1.run.app/index.php/';
    } else if (serverType === 'cam-server') {
      this.baseURL = 'https://api.smartposkh.com/index.php/';
    } else if (serverType === 'test-server') {
      this.baseURL = 'https://testapi.smartposkh.com/index.php/';
    } else if (serverType === 'custom') {
      const trimmed = customUrl.trim();
      this.baseURL = trimmed ? (trimmed.endsWith('/') ? trimmed : `${trimmed}/`) : '';
    }
  }

  post<T = unknown>(functionName: string, params: unknown[] = [], timeoutSeconds = 60): Promise<T> {
    const postObj: Record<string, unknown> = {
      params,
      shop_key: this.shop_key,
      timezone_offset: this.timezone_offset,
      user_id: this.login_user_id,
      filter_date_by: this.filter_date_by,
    };
    return this.apiHelper.post<T>(this.baseURL + functionName, postObj, timeoutSeconds);
  }
}
