import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonModal,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { catchError, exhaustMap, map, of, type Subscription, switchMap, timeout, timer } from 'rxjs';

import { environment } from '../../environments/environment';
import { PRODUCT_API_BACKENDS, type ProductApiBackend, type ProductBackendSelection } from '../product-api';

import {
  AiAssistantService,
  type AiAvailability,
  type AiAvailabilityStatus,
  type AiChatMessage,
  type AiCatalogProduct,
} from './ai-assistant.service';

interface ConversationEntry extends AiChatMessage {
  createdAt: Date;
  backend: ProductApiBackend;
  products?: AiCatalogProduct[];
}

export interface AssistantProductSelection {
  backend: ProductApiBackend;
  id: number;
}

const OFFLINE: AiAvailability = {
  available: false,
  status: 'PROVIDER_UNAVAILABLE',
  message: 'Our AI assistant is temporarily unavailable. Please try again later.',
};

@Component({
  selector: 'app-product-assistant',
  templateUrl: './product-assistant.component.html',
  styleUrls: ['./product-assistant.component.scss'],
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    IonButton,
    IonButtons,
    IonContent,
    IonFooter,
    IonHeader,
    IonModal,
    IonTitle,
    IonToolbar,
  ],
})
export class ProductAssistantComponent {
  private readonly assistant = inject(AiAssistantService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly conversation = viewChild<IonContent>('conversation');
  private readonly status = signal<{ selection: ProductBackendSelection; availability: AiAvailability } | null>(null);
  private activeChat?: Subscription;
  private activeSelection?: ProductBackendSelection;
  private pendingProduct?: AssistantProductSelection;

  readonly selection = input.required<ProductBackendSelection>();
  readonly viewProduct = output<AssistantProductSelection>();
  readonly isOpen = signal(false);
  readonly isSending = signal(false);
  readonly messages = signal<ConversationEntry[]>([]);
  readonly draft = signal('');
  readonly error = signal('');
  readonly welcomeMessage =
    "Hi! I'm your Product Assistant. I can help you discover products, compare options and find the right products for your needs. What are you looking for?";
  readonly prompts = [
    'Find the cheapest products.',
    'Recommend something for software development.',
    'Show me products under $500.',
    'Find alternatives to a product.',
  ];
  readonly availability = computed(() => {
    const status = this.status();
    return status?.selection === this.selection() ? status.availability : OFFLINE;
  });
  readonly statusMessage = computed(() => this.availability().message);
  readonly entryPointVisible = computed(() => this.availability().status !== 'DISABLED');

  constructor() {
    toObservable(this.selection)
      .pipe(
        switchMap((selection) => {
          this.status.set(null);
          return timer(0, 30_000).pipe(
            exhaustMap(() =>
              this.assistant.getStatus(selection.backend).pipe(
                timeout({ first: 60_000 }),
                catchError(() => of(OFFLINE)),
                map((availability) => ({ selection, availability })),
              ),
            ),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ selection, availability }) => {
        if (selection !== this.selection()) {
          return;
        }
        this.status.set({ selection, availability });
        if (availability.status === 'DISABLED') {
          this.isOpen.set(false);
        }
      });

    effect(() => {
      const selection = this.selection();
      if (this.activeSelection && this.activeSelection !== selection) {
        this.cancelChat();
        this.error.set('The message was canceled because the selected backend changed.');
      }
    });

    effect(() => {
      this.messages();
      this.isSending();
      this.statusMessage();
      if (this.isOpen()) {
        queueMicrotask(() => void this.conversation()?.scrollToBottom(200));
      }
    });
  }

  open(): void {
    this.isOpen.set(true);
  }

  scrollToLatest(): void {
    void this.conversation()?.scrollToBottom(200);
  }

  close(): void {
    this.isOpen.set(false);
  }

  onDismiss(): void {
    this.isOpen.set(false);
    if (this.pendingProduct) {
      this.viewProduct.emit(this.pendingProduct);
      this.pendingProduct = undefined;
    }
  }

  startNewConversation(): void {
    this.cancelChat();
    this.messages.set([]);
    this.error.set('');
    this.draft.set('');
  }

  usePrompt(prompt: string): void {
    this.draft.set(prompt);
    this.send();
  }

  send(): void {
    const content = this.draft().trim();
    if (!content || this.isSending() || !this.availability().available) {
      return;
    }
    if (content.length > 2000) {
      this.error.set('Please keep your message under 2,000 characters.');
      return;
    }

    const selection = this.selection();
    const history: AiChatMessage[] = [
      ...this.messages().map(({ role, content: message }) => ({ role, content: message })),
      { role: 'user' as const, content },
    ].slice(-20);
    this.messages.update((messages) => [
      ...messages,
      { role: 'user', content, createdAt: new Date(), backend: selection.backend },
    ]);
    this.draft.set('');
    this.error.set('');
    this.isSending.set(true);
    this.activeSelection = selection;

    this.activeChat = this.assistant
      .chat(selection.backend, history)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (selection !== this.selection()) {
            this.cancelChat();
            this.error.set('The message was canceled because the selected backend changed.');
            return;
          }
          this.messages.update((messages) => [
            ...messages,
            { ...response.message, createdAt: new Date(), backend: selection.backend, products: response.products },
          ]);
          this.cancelChat();
        },
        error: (error: unknown) => {
          this.error.set(this.errorMessage(error));
          this.cancelChat();
        },
      });
  }

  onInputKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send();
    }
  }

  showProduct(backend: ProductApiBackend, id: number): void {
    this.pendingProduct = { backend, id };
    this.close();
  }

  backendLabel(backend: ProductApiBackend): string {
    return PRODUCT_API_BACKENDS.find((option) => option.value === backend)?.label ?? backend;
  }

  productImage(product: AiCatalogProduct): string {
    const baseUrl = new URL(`${environment.imageBaseUrl.replace(/\/?$/, '/')}`, window.location.origin);
    return new URL(product.image, baseUrl).toString();
  }

  statusLabel(status: AiAvailabilityStatus): string {
    switch (status) {
      case 'ONLINE':
        return 'Online';
      case 'RATE_LIMITED':
        return 'Temporarily busy';
      case 'QUOTA_EXCEEDED':
      case 'PROVIDER_UNAVAILABLE':
        return 'Offline';
      case 'DISABLED':
        return 'Unavailable';
    }
  }

  private cancelChat(): void {
    this.activeChat?.unsubscribe();
    this.activeChat = undefined;
    this.activeSelection = undefined;
    this.isSending.set(false);
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 503) {
      return 'The AI assistant is temporarily unavailable. Please try again later.';
    }
    if (error instanceof HttpErrorResponse && error.status >= 500) {
      return 'The AI assistant encountered an error. Please try again.';
    }
    return 'I couldn’t send your message. Please check your connection and try again.';
  }
}
