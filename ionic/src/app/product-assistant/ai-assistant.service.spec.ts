import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';
import { environment as productionEnvironment } from '../../environments/environment.prod';
import { PRODUCT_API_BACKENDS } from '../product-api';

import { AiAssistantService } from './ai-assistant.service';

describe('AiAssistantService', () => {
  let service: AiAssistantService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AiAssistantService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the configured server and selected backend for status and chat', () => {
    const originalQuarkus = environment.aiApi.quarkus;
    const originalNestjs = environment.aiApi.nestjs;
    environment.aiApi.quarkus = 'https://example.test/custom/quarkus';
    environment.aiApi.nestjs = 'https://example.test/custom/nestjs';
    try {
      service.getStatus('quarkus').subscribe((status) => expect(status.status).toBe('ONLINE'));
      http
        .expectOne('https://example.test/custom/quarkus/status')
        .flush({ available: true, status: 'ONLINE', message: null });

      const messages = [{ role: 'user' as const, content: 'Find a laptop' }];
      service.chat('nestjs', messages).subscribe();
      const request = http.expectOne('https://example.test/custom/nestjs/chat');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ messages });
      request.flush({ message: { role: 'assistant', content: 'Hello' }, products: [] });
    } finally {
      environment.aiApi.quarkus = originalQuarkus;
      environment.aiApi.nestjs = originalNestjs;
    }
  });

  it.each(PRODUCT_API_BACKENDS)('configures public AI paths for $label', ({ value }) => {
    expect(environment.aiApi[value]).toBe(`/api/${value}/ai`);
    expect(productionEnvironment.aiApi[value]).toBe(`https://showcase.draaisma.tech/api/${value}/ai`);
    service.getStatus(value).subscribe();
    http.expectOne(`/api/${value}/ai/status`).flush({ available: true, status: 'ONLINE', message: null });
    service.chat(value, [{ role: 'user', content: 'Find a product' }]).subscribe();
    http.expectOne(`/api/${value}/ai/chat`).flush({ message: { role: 'assistant', content: 'Hello' }, products: [] });
  });

  it.each([
    null,
    {},
    { available: true, status: 'UNKNOWN', message: null },
    { available: true, status: 'PROVIDER_UNAVAILABLE', message: null },
  ])('rejects an invalid status response: %j', (payload) => {
    let failure: unknown;
    service.getStatus('springboot').subscribe({ error: (error: unknown) => (failure = error) });
    http.expectOne('/api/springboot/ai/status').flush(payload);
    expect(failure).toBeInstanceOf(Error);
  });
});
