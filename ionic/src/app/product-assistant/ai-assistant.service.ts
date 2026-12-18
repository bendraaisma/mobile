import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import type { ProductApiBackend } from '../product-api';

export type AiAvailabilityStatus = 'ONLINE' | 'RATE_LIMITED' | 'QUOTA_EXCEEDED' | 'PROVIDER_UNAVAILABLE' | 'DISABLED';

export interface AiAvailability {
  available: boolean;
  status: AiAvailabilityStatus;
  message: string | null;
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiCatalogProduct {
  id: number;
  title: string;
  price: number;
  description: string;
  category: string;
  image: string;
}

export interface AiChatResult {
  message: AiChatMessage;
  products: AiCatalogProduct[];
}

@Injectable({ providedIn: 'root' })
export class AiAssistantService {
  private readonly http = inject(HttpClient);

  getStatus(backend: ProductApiBackend): Observable<AiAvailability> {
    return this.http.get<unknown>(`${environment.aiApi[backend]}/status`).pipe(
      map((response) => {
        if (!isAvailability(response)) {
          throw new Error('Invalid AI availability response');
        }
        return response;
      }),
    );
  }

  chat(backend: ProductApiBackend, messages: AiChatMessage[]): Observable<AiChatResult> {
    return this.http.post<AiChatResult>(`${environment.aiApi[backend]}/chat`, { messages });
  }
}

function isAvailability(value: unknown): value is AiAvailability {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('available' in value) ||
    !('status' in value) ||
    !('message' in value)
  ) {
    return false;
  }

  const statuses: readonly unknown[] = ['ONLINE', 'RATE_LIMITED', 'QUOTA_EXCEEDED', 'PROVIDER_UNAVAILABLE', 'DISABLED'];
  return (
    typeof value.available === 'boolean' &&
    statuses.includes(value.status) &&
    value.available === (value.status === 'ONLINE') &&
    (value.message === null || typeof value.message === 'string')
  );
}
