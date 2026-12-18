import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../environments/environment';

import { HomePage } from './home.page';

const PRODUCTS = [
  {
    id: 1,
    title: 'Blue Shirt',
    price: 20,
    description: 'A blue shirt',
    category: 'clothing',
    image: 'images/shirt.jpg',
    rating: { rate: 4.2, count: 10 },
  },
  {
    id: 2,
    title: 'Gold Ring',
    price: 45,
    description: 'A gold ring',
    category: 'jewelry',
    image: 'images/ring.jpg',
    rating: { rate: 4.8, count: 20 },
  },
];

describe('HomePage', () => {
  let component: HomePage;
  let fixture: ComponentFixture<HomePage>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(HomePage);
    component = fixture.componentInstance;
    httpMock.expectOne(environment.productsApi.springboot).flush(PRODUCTS);
    fixture.detectChanges();
  });

  afterEach(() => httpMock.verify());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('labels the backend implementation selector', () => {
    const selector: HTMLIonSelectElement = fixture.nativeElement.querySelector('ion-select.backend-selector');
    expect(selector.getAttribute('label')).toBe('Backend implementation');
    expect(selector.shadowRoot?.querySelector('button')?.getAttribute('aria-label')).toContain(
      'Select backend implementation',
    );
  });

  it('shows the language and framework for each backend option', () => {
    const options: NodeListOf<HTMLIonSelectOptionElement> = fixture.nativeElement.querySelectorAll(
      'ion-select.backend-selector ion-select-option',
    );
    expect(Array.from(options, (option) => [option.value, option.textContent?.trim()])).toEqual([
      ['springboot', 'Java / Spring Boot'],
      ['quarkus', 'Java / Quarkus'],
      ['micronaut', 'Java / Micronaut'],
      ['django', 'Python / Django'],
      ['fast', 'Python / FastAPI'],
      ['aspnet', 'C# / ASP.NET Core'],
      ['nestjs', 'Node.js / NestJS'],
    ]);
  });

  it('loads products from a selected backend', () => {
    component.selectBackend(new CustomEvent('ionChange', { detail: { value: 'quarkus' } }));

    httpMock.expectOne(environment.productsApi.quarkus).flush([PRODUCTS[1]]);
    fixture.detectChanges();

    expect(component.backend()).toBe('quarkus');
    expect(component.products().map((product) => product.title)).toEqual(['Gold Ring']);
    expect(fixture.nativeElement.querySelector('.product-count').textContent).toContain('1 product from Quarkus');
  });

  it('opens an assistant result using the catalogue from its original backend', () => {
    component.selectBackend(new CustomEvent('ionChange', { detail: { value: 'quarkus' } }));
    httpMock.expectOne(environment.productsApi.quarkus).flush([PRODUCTS[1]]);
    component.openAssistantProduct({ backend: 'springboot', id: 1 });
    expect(component.isLoading()).toBe(true);
    httpMock.expectOne(environment.productsApi.springboot).flush(PRODUCTS);

    expect(component.backend()).toBe('springboot');
    expect(component.selectedProduct()?.title).toBe('Blue Shirt');
    component.addToCart(component.selectedProduct()!);
    expect(component.cartItems()[0].id).toBe(1);
  });

  it('resolves product images against an absolute image base URL', () => {
    const originalBaseUrl = environment.imageBaseUrl;
    environment.imageBaseUrl = 'https://example.test/image';
    try {
      component.refreshProducts();
      httpMock.expectOne(environment.productsApi.springboot).flush(PRODUCTS);
      expect(component.products()[0].image).toBe('https://example.test/image/images/shirt.jpg');
    } finally {
      environment.imageBaseUrl = originalBaseUrl;
    }
  });

  it('shows the total API count even when product filters are active', () => {
    component.onSearchInput(new CustomEvent('ionInput', { detail: { value: 'ring' } }));
    fixture.detectChanges();

    expect(component.filteredProducts()).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.product-count').textContent).toContain('2 products from Spring Boot');
  });

  it('shows loading and error status instead of a misleading product count', () => {
    component.refreshProducts();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.product-count').textContent).toContain('Loading Spring Boot');

    httpMock
      .expectOne(environment.productsApi.springboot)
      .flush('Unavailable', { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.product-count').textContent).toContain('Spring Boot unavailable');
    expect(component.products()).toHaveLength(2);
  });

  it('filters products by title and selected category', () => {
    component.onSearchInput(new CustomEvent('ionInput', { detail: { value: 'ring' } }));
    expect(component.filteredProducts().map((product) => product.title)).toEqual(['Gold Ring']);

    component.onSearchInput(new CustomEvent('ionInput', { detail: { value: '' } }));
    component.toggleCategory('clothing');
    expect(component.filteredProducts().map((product) => product.title)).toEqual(['Blue Shirt']);
  });

  it('renders five-star ratings and toggles descriptions independently', () => {
    expect(fixture.nativeElement.querySelectorAll('.product-rating .star')).toHaveLength(10);
    expect(component.stars(4.8)).toEqual(['full', 'full', 'full', 'full', 'half']);

    const toggles = fixture.nativeElement.querySelectorAll('.description-toggle');
    toggles[0].click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.product-description')[0].classList).toContain('expanded');
    expect(toggles[0].getAttribute('aria-expanded')).toBe('true');
    expect(toggles[1].getAttribute('aria-expanded')).toBe('false');
  });

  it('opens the cart drawer on request and closes it when dismissed', () => {
    expect(component.isCartOpen()).toBe(false);
    component.toggleCart();
    fixture.detectChanges();
    expect(component.isCartOpen()).toBe(true);

    fixture.nativeElement.querySelector('ion-modal').dispatchEvent(new CustomEvent('didDismiss'));
    fixture.detectChanges();
    expect(component.isCartOpen()).toBe(false);
  });

  it('updates cart quantities and restores a removed item', () => {
    component.addToCart(component.products()[0]);
    component.addToCart(component.products()[0]);
    expect(component.cartItems()[0].quantity).toBe(2);
    expect(component.addedProduct()).toBe('Blue Shirt');

    component.decrement(1);
    expect(component.cartTotal()).toBe(20);
    component.remove(1);
    expect(component.cartItems()).toHaveLength(0);
    expect(component.pendingUndo()?.item.title).toBe('Blue Shirt');

    component.undoRemoval();
    expect(component.cartItems()[0].quantity).toBe(1);
    expect(component.cartTotal()).toBe(20);
    expect(component.pendingUndo()).toBeNull();
  });

  it('restores the latest removed item in its original position with its quantity', () => {
    component.addToCart(component.products()[0]);
    component.addToCart(component.products()[1]);
    component.increment(1);
    component.remove(1);

    component.undoRemoval();

    expect(component.cartItems().map((item) => [item.id, item.quantity])).toEqual([
      [1, 2],
      [2, 1],
    ]);
  });
});
