import { HttpErrorResponse } from '@angular/common/http';
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';

import type { ProductBackendSelection } from '../product-api';

import { AiAssistantService, type AiAvailability, type AiChatResponse } from './ai-assistant.service';
import { ProductAssistantComponent } from './product-assistant.component';

const ONLINE: AiAvailability = { available: true, status: 'ONLINE', message: null };
const PRODUCT_RESPONSE: AiChatResponse = {
  message: { role: 'assistant', content: ' Here is a match.' },
  products: [
    { id: 12, title: 'Laptop', price: 499, description: 'A laptop', category: 'electronics', image: 'laptop.png' },
  ],
};

describe('ProductAssistantComponent', () => {
  let fixture: ComponentFixture<ProductAssistantComponent>;
  let component: ProductAssistantComponent;
  let response: Subject<AiChatResponse>;
  let service: { getStatus: ReturnType<typeof vi.fn>; chat: ReturnType<typeof vi.fn> };

  async function createComponent(status: AiAvailability = ONLINE): Promise<void> {
    response = new Subject<AiChatResponse>();
    service = {
      getStatus: vi.fn(() => of(status)),
      chat: vi.fn(() => response),
    };
    await TestBed.configureTestingModule({
      imports: [ProductAssistantComponent],
      providers: [{ provide: AiAssistantService, useValue: service }],
    }).compileComponents();
    fixture = TestBed.createComponent(ProductAssistantComponent);
    fixture.componentRef.setInput('selection', { backend: 'springboot' } satisfies ProductBackendSelection);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  it('sends chat to the selected backend and associates results with that backend', async () => {
    await createComponent();
    component.draft.set(' Find a laptop. ');
    component.send();
    expect(service.chat).toHaveBeenCalledWith('springboot', [{ role: 'user', content: 'Find a laptop.' }]);
    response.next(PRODUCT_RESPONSE);

    expect(component.messages()).toHaveLength(2);
    expect(component.messages()[1].backend).toBe('springboot');
    expect(component.messages()[1].products).toEqual(PRODUCT_RESPONSE.products);
    expect(component.isSending()).toBe(false);
  });

  it('cancels a pending message when a new conversation starts', async () => {
    await createComponent();
    component.draft.set('Find a laptop.');
    component.send();
    component.startNewConversation();
    response.next(PRODUCT_RESPONSE);
    expect(response.observed).toBe(false);
    expect(component.messages()).toEqual([]);
    expect(component.isSending()).toBe(false);
  });

  it('shows offline and cancels pending chat when a backend has no AI status endpoint', async () => {
    await createComponent();
    service.getStatus.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    component.draft.set('Find a laptop.');
    component.send();
    fixture.componentRef.setInput('selection', { backend: 'quarkus' } satisfies ProductBackendSelection);
    fixture.detectChanges();
    expect(component.availability().available).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    response.next(PRODUCT_RESPONSE);

    expect(service.getStatus).toHaveBeenLastCalledWith('quarkus');
    expect(component.statusLabel(component.availability().status)).toBe('Offline');
    expect(component.messages().map((message) => message.content)).toEqual(['Find a laptop.']);
    expect(component.error()).toContain('backend changed');
    expect(component.isSending()).toBe(false);
    component.open();
    expect(component.error()).toContain('backend changed');
  });

  it('does not accept stale chat or status after switching away and back', async () => {
    await createComponent();
    component.draft.set('Find a laptop.');
    component.send();
    fixture.componentRef.setInput('selection', { backend: 'quarkus' } satisfies ProductBackendSelection);
    fixture.detectChanges();
    fixture.componentRef.setInput('selection', { backend: 'springboot' } satisfies ProductBackendSelection);
    fixture.detectChanges();
    expect(component.availability().available).toBe(false);
    response.next(PRODUCT_RESPONSE);
    expect(component.messages()).toHaveLength(1);
    expect(component.error()).toContain('backend changed');
  });

  it('keeps a slow status request alive across polling ticks', async () => {
    await createComponent();
    vi.useFakeTimers();
    const pending = new Subject<AiAvailability>();
    service.getStatus.mockClear();
    service.getStatus.mockReturnValue(pending);
    fixture.componentRef.setInput('selection', { backend: 'quarkus' } satisfies ProductBackendSelection);
    fixture.detectChanges();
    vi.advanceTimersByTime(0);
    vi.advanceTimersByTime(30_000);
    expect(service.getStatus).toHaveBeenCalledTimes(1);
    expect(pending.observed).toBe(true);
    pending.next(ONLINE);
    expect(component.availability().available).toBe(true);
  });

  it('ignores a previous backend’s pending status response', async () => {
    await createComponent();
    vi.useFakeTimers();
    const pending = new Subject<AiAvailability>();
    service.getStatus.mockReturnValue(pending);
    fixture.componentRef.setInput('selection', { backend: 'quarkus' } satisfies ProductBackendSelection);
    fixture.detectChanges();
    vi.advanceTimersByTime(0);
    expect(pending.observed).toBe(true);

    fixture.componentRef.setInput('selection', { backend: 'nestjs' } satisfies ProductBackendSelection);
    fixture.detectChanges();
    expect(pending.observed).toBe(false);
    pending.next(ONLINE);
    expect(component.availability().available).toBe(false);
  });

  it('marks a backend offline when its status request times out', async () => {
    await createComponent();
    vi.useFakeTimers();
    const pending = new Subject<AiAvailability>();
    service.getStatus.mockReturnValueOnce(pending).mockReturnValue(new Subject<AiAvailability>());
    fixture.componentRef.setInput('selection', { backend: 'quarkus' } satisfies ProductBackendSelection);
    fixture.detectChanges();
    vi.advanceTimersByTime(0);
    vi.advanceTimersByTime(60_000);
    expect(pending.observed).toBe(false);
    expect(component.statusLabel(component.availability().status)).toBe('Offline');
  });

  it('opens a product from its original backend after the assistant closes', async () => {
    await createComponent();
    component.draft.set('Find a laptop.');
    component.send();
    response.next(PRODUCT_RESPONSE);
    fixture.componentRef.setInput('selection', { backend: 'quarkus' } satisfies ProductBackendSelection);
    fixture.detectChanges();
    const selected = vi.fn();
    component.viewProduct.subscribe(selected);
    component.open();
    component.showProduct(component.messages()[1].backend, 12);

    expect(component.isOpen()).toBe(false);
    expect(selected).not.toHaveBeenCalled();
    component.onDismiss();
    expect(selected).toHaveBeenCalledWith({ backend: 'springboot', id: 12 });
    expect(component.messages()).toHaveLength(2);
  });

  it('shows server failures and hides the launcher for a disabled assistant', async () => {
    await createComponent();
    component.draft.set('Find a laptop.');
    component.send();
    response.error(new HttpErrorResponse({ status: 500 }));
    expect(component.error()).toContain('encountered an error');

    service.getStatus.mockReturnValue(of({ available: false, status: 'DISABLED', message: null }));
    fixture.componentRef.setInput('selection', { backend: 'quarkus' } satisfies ProductBackendSelection);
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(component.entryPointVisible()).toBe(false);
  });
});
