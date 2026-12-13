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

  it('loads products from a selected backend', () => {
    component.selectBackend(new CustomEvent('ionChange', { detail: { value: 'quarkus' } }));

    httpMock.expectOne(environment.productsApi.quarkus).flush([PRODUCTS[1]]);
    fixture.detectChanges();

    expect(component.backend()).toBe('quarkus');
    expect(component.products().map((product) => product.title)).toEqual(['Gold Ring']);
    expect(fixture.nativeElement.querySelector('.product-count').textContent).toContain('1 product from Quarkus');
  });

  it('shows the total API count even when product filters are active', () => {
    component.onSearchInput(new CustomEvent('ionInput', { detail: { value: 'ring' } }));
    fixture.detectChanges();

    expect(component.filteredProducts()).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.product-count').textContent).toContain('2 products from Spring Boot');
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

  it('keeps the cart open by default and allows it to collapse and reopen', () => {
    const cartContent = fixture.nativeElement.querySelector('#cart-content') as HTMLElement;
    const toggle = fixture.nativeElement.querySelector('.cart-toggle') as HTMLElement;

    expect(component.isCartOpen()).toBe(true);
    expect(cartContent.hidden).toBe(false);
    expect(toggle.textContent?.trim()).toContain('Collapse');

    toggle.click();
    fixture.detectChanges();
    expect(component.isCartOpen()).toBe(false);
    expect(cartContent.hidden).toBe(true);
    expect(toggle.textContent?.trim()).toContain('Expand');

    toggle.click();
    fixture.detectChanges();
    expect(component.isCartOpen()).toBe(true);
    expect(cartContent.hidden).toBe(false);
  });

  it('updates cart quantities and restores a removed item', () => {
    component.addToCart(component.products()[0]);
    component.addToCart(component.products()[0]);
    expect(component.cartItems()[0].quantity).toBe(2);

    component.decrement(1);
    expect(component.cartTotal()).toBe(20);
    component.remove(1);
    expect(component.cartItems()).toHaveLength(0);
    expect(component.isUndoToastOpen()).toBe(true);

    component.undoRemoval();
    expect(component.cartItems()[0].quantity).toBe(1);
    expect(component.cartTotal()).toBe(20);
    expect(component.pendingUndo()).toBeNull();
  });
});
