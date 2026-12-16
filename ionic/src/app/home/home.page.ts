import { CurrencyPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonCol,
  IonContent,
  IonGrid,
  IonHeader,
  IonImg,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonNote,
  IonRow,
  IonSearchbar,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonText,
  IonTitle,
  IonToast,
  IonToolbar,
  IonFooter,
} from '@ionic/angular';
import type { Subscription } from 'rxjs';

import { environment } from '../../environments/environment';
import { PRODUCT_API_BACKENDS, type ProductApiBackend, type ProductBackendSelection } from '../product-api';
import {
  type AssistantProductSelection,
  ProductAssistantComponent,
} from '../product-assistant/product-assistant.component';

const CART_KEY = 'ee_cart_items';
const SEARCH_KEY = 'ee_search_query';
const CATEGORIES_KEY = 'ee_selected_categories';

interface Product {
  id: number;
  title: string;
  price: number;
  description: string;
  category: string;
  image: string;
  rating: { rate: number; count: number };
}

interface CartItem extends Product {
  quantity: number;
}

interface RemovedCartItem {
  item: CartItem;
  index: number;
}

function isProductApiBackend(value: string): value is ProductApiBackend {
  return PRODUCT_API_BACKENDS.some((option) => option.value === value);
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const stored = localStorage.getItem(key);
    return stored ? (JSON.parse(stored) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable in private browsing or restricted webviews.
  }
}

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [
    CurrencyPipe,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonCol,
    IonContent,
    IonGrid,
    IonHeader,
    IonImg,
    IonItem,
    IonLabel,
    IonList,
    IonModal,
    IonNote,
    IonRow,
    IonSearchbar,
    IonSelect,
    IonSelectOption,
    IonSpinner,
    IonText,
    IonTitle,
    IonToast,
    IonToolbar,
    IonFooter,
    ProductAssistantComponent,
  ],
})
export class HomePage {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private activeRequest?: Subscription;

  readonly backendOptions = PRODUCT_API_BACKENDS;
  readonly backendSelection = signal<ProductBackendSelection>({ backend: 'springboot' });
  readonly backend = computed(() => this.backendSelection().backend);
  readonly products = signal<Product[]>([]);
  readonly isLoading = signal(true);
  readonly error = signal<string | null>(null);
  readonly searchQuery = signal(readStorage(SEARCH_KEY, ''));
  readonly selectedCategories = signal<string[]>(readStorage(CATEGORIES_KEY, []));
  readonly cartItems = signal<CartItem[]>(readStorage(CART_KEY, []));
  readonly pendingUndo = signal<RemovedCartItem | null>(null);
  readonly isCartOpen = signal(false);
  readonly addedProduct = signal<string | null>(null);
  readonly expandedDescriptions = signal(new Set<number>());
  readonly selectedProductId = signal<number | null>(null);
  readonly selectedProduct = computed(() => this.products().find((product) => product.id === this.selectedProductId()));

  readonly categories = computed(() =>
    [...new Set(this.products().map((product) => product.category))].sort((a, b) => a.localeCompare(b)),
  );
  readonly filteredProducts = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const selected = this.selectedCategories();
    return this.products().filter(
      (product) =>
        (!query || product.title.toLowerCase().includes(query)) &&
        (selected.length === 0 || selected.includes(product.category)),
    );
  });
  readonly cartTotal = computed(() => this.cartItems().reduce((total, item) => total + item.price * item.quantity, 0));
  readonly cartCount = computed(() => this.cartItems().reduce((count, item) => count + item.quantity, 0));

  constructor() {
    effect(() => {
      writeStorage(SEARCH_KEY, this.searchQuery());
      writeStorage(CATEGORIES_KEY, JSON.stringify(this.selectedCategories()));
      writeStorage(CART_KEY, JSON.stringify(this.cartItems()));
    });
    this.destroyRef.onDestroy(() => this.activeRequest?.unsubscribe());
    this.refreshProducts();
  }

  selectBackend(event: CustomEvent<{ value: string }>): void {
    const backend = event.detail.value;
    if (!isProductApiBackend(backend)) {
      return;
    }

    this.selectProductBackend(backend);
  }

  openAssistantProduct(selection: AssistantProductSelection): void {
    this.selectProductBackend(selection.backend);
    this.selectedProductId.set(selection.id);
  }

  private selectProductBackend(backend: ProductApiBackend): void {
    if (backend === this.backend()) {
      return;
    }
    this.backendSelection.set({ backend });
    this.products.set([]);
    this.refreshProducts();
  }

  refreshProducts(): void {
    this.activeRequest?.unsubscribe();
    this.isLoading.set(true);
    this.error.set(null);

    this.activeRequest = this.http.get<Product[]>(environment.productsApi[this.backend()]).subscribe({
      next: (products) => {
        const imageBaseUrl = new URL(`${environment.imageBaseUrl.replace(/\/?$/, '/')}`, window.location.origin);
        this.products.set(
          products.map((product) => ({
            ...product,
            image: new URL(product.image, imageBaseUrl).toString(),
          })),
        );
        this.isLoading.set(false);
      },
      error: () => {
        this.error.set(
          `Could not load products from ${this.backendLabel()}. Check that the backend is running and try again.`,
        );
        this.isLoading.set(false);
      },
    });
  }

  backendLabel(): string {
    return this.backendOptions.find((option) => option.value === this.backend())?.label ?? '';
  }

  toggleCart(): void {
    this.isCartOpen.update((isOpen) => !isOpen);
  }

  stars(rate: number): ('full' | 'half' | 'empty')[] {
    return Array.from({ length: 5 }, (_, index) => {
      if (rate >= index + 1) return 'full';
      if (rate >= index + 0.5) return 'half';
      return 'empty';
    });
  }

  isDescriptionExpanded(id: number): boolean {
    return this.expandedDescriptions().has(id);
  }

  toggleDescription(id: number): void {
    this.expandedDescriptions.update((expanded) => {
      const updated = new Set(expanded);
      if (updated.has(id)) {
        updated.delete(id);
      } else {
        updated.add(id);
      }
      return updated;
    });
  }

  onSearchInput(event: CustomEvent<{ value?: string | null }>): void {
    this.searchQuery.set(event.detail.value ?? '');
  }

  toggleCategory(category: string): void {
    this.selectedCategories.update((selected) =>
      selected.includes(category) ? selected.filter((item) => item !== category) : [...selected, category],
    );
  }

  addToCart(product: Product): void {
    this.pendingUndo.set(null);
    this.cartItems.update((items) => {
      const existing = items.find((item) => item.id === product.id);
      return existing
        ? items.map((item) => (item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item))
        : [...items, { ...product, quantity: 1 }];
    });
    this.addedProduct.set(product.title);
  }

  increment(id: number): void {
    this.pendingUndo.set(null);
    this.cartItems.update((items) =>
      items.map((item) => (item.id === id ? { ...item, quantity: item.quantity + 1 } : item)),
    );
  }

  decrement(id: number): void {
    this.pendingUndo.set(null);
    this.cartItems.update((items) =>
      items.map((item) => (item.id === id ? { ...item, quantity: Math.max(1, item.quantity - 1) } : item)),
    );
  }

  remove(id: number): void {
    const items = this.cartItems();
    const index = items.findIndex((item) => item.id === id);
    if (index < 0) {
      return;
    }

    this.pendingUndo.set({ item: items[index], index });
    this.cartItems.set(items.filter((item) => item.id !== id));
  }

  undoRemoval(): void {
    const removed = this.pendingUndo();
    if (!removed) {
      return;
    }

    this.cartItems.update((items) => {
      const restored = [...items];
      restored.splice(Math.min(removed.index, restored.length), 0, removed.item);
      return restored;
    });
    this.pendingUndo.set(null);
  }
}
