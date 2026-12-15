import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ApiHelperService {
  private readonly http = inject(HttpClient);

  post<T = unknown>(url: string, postData: unknown, timeoutSeconds = 60): Promise<T> {
    const body = JSON.stringify(postData);
    return firstValueFrom(this.http.post<T>(url, body).pipe(timeout(timeoutSeconds * 1000)));
  }

  postBlob(url: string, postData: unknown, timeoutSeconds = 30): Promise<Blob> {
    const body = JSON.stringify(postData);
    return firstValueFrom(this.http.post(url, body, { responseType: 'blob' }).pipe(timeout(timeoutSeconds * 1000)));
  }
}
