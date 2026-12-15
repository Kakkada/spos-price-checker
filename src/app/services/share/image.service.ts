import { Injectable, inject } from '@angular/core';

import { ApiService } from '../core/api/api.service';

@Injectable({ providedIn: 'root' })
export class ImageService {
  private readonly api = inject(ApiService);

  getFromDatabase(table: string, dataColumn: string, mimeColumn: string, id: number): Promise<Blob> {
    const postData = {
      params: [table, dataColumn, mimeColumn, id.toString()],
      shop_key: this.api.shop_key,
    };
    return this.api.apiHelper.postBlob(this.api.baseURL + 'share.image/get', postData);
  }

  createBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }
}
