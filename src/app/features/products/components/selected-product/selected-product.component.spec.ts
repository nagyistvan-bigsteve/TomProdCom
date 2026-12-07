import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { vi } from 'vitest';
import { Category, Unit_id } from '@core/models/enums';
import { MatSnackBar } from '@angular/material/snack-bar';
import { GradedStock, Price2, Product } from '@core/models/models';
import { ProductStore } from '@features/products/store/product.store';
import { SelectedProductComponent } from './selected-product.component';

const product: Product = {
  id: 1,
  name: '7.5x15x400',
  unit_id: Unit_id.M3,
  size_id: 0,
  thickness: 7.5,
  width: 15,
  length: 400,
  m2_util: 0,
  m2_brut: 0,
  piece_per_pack: 0,
};

const grades = (a: number): Record<number, GradedStock> => ({
  1: {
    [Category.A]: { id: 11, product_id: 1, category_id: Category.A, stock: a, booked_stock: 0 },
    [Category.AB]: { id: 13, product_id: 1, category_id: Category.AB, stock: 49, booked_stock: 0 },
  },
});

describe('SelectedProductComponent', () => {
  let component: SelectedProductComponent;
  let fixture: ComponentFixture<SelectedProductComponent>;
  const stocksByProduct = signal(grades(40));
  const pricesForSelectedProduct = signal<Price2[]>([]);
  const priceA: Price2 = { id: 7, unit_id: Unit_id.M3, size_id: 0, category_id: Category.A, price: 1500, product_id: null as unknown as number };

  beforeEach(async () => {
    stocksByProduct.set(grades(40));
    pricesForSelectedProduct.set([]);
    await TestBed.configureTestingModule({
      imports: [SelectedProductComponent],
      providers: [
        {
          provide: ProductStore,
          useValue: {
            stocksByProduct,
            pricesForSelectedProduct,
            setSelectedProduct: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SelectedProductComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('selectedProduct', product);
    fixture.detectChanges();
  });

  it('shows the stock of the grade a T item is taken from (A)', () => {
    component.selectedCategory = Category.T;
    expect(component.currentStock?.category_id).toBe(Category.A);

    component.selectedCategory = Category.AB;
    expect(component.currentStock?.category_id).toBe(Category.AB);
  });

  it('follows a stock reload instead of keeping the value from when it was picked', () => {
    expect(component.currentStock?.stock).toBe(40);
    stocksByProduct.set(grades(12));
    expect(component.currentStock?.stock).toBe(12);
  });

  it('does not keep the previous product price for a product without prices', () => {
    pricesForSelectedProduct.set([priceA]);
    fixture.componentRef.setInput('selectedProduct', { ...product, id: 2 });
    fixture.detectChanges();
    expect(component.calculatedPrice).toBeCloseTo(1500 * 0.045); // 7.5 x 15 x 400 cm

    pricesForSelectedProduct.set([]);
    fixture.componentRef.setInput('selectedProduct', { ...product, id: 3 });
    fixture.detectChanges();
    component.quantity = '4';
    component.validateInput();
    expect(component.selectedPrice).toBeUndefined();
    expect(component.calculatedPrice).toBe(0);
  });

  it('refuses to add a product without a price', async () => {
    const emitted = vi.fn();
    component.addProduct.subscribe(emitted);
    const open = vi.spyOn(fixture.debugElement.injector.get(MatSnackBar), 'open');

    component.addNewProduct();
    await new Promise((resolve) => setTimeout(resolve));

    expect(emitted).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalled();
  });

  it('adds a priced product', async () => {
    pricesForSelectedProduct.set([priceA]);
    fixture.componentRef.setInput('selectedProduct', { ...product, id: 2 });
    fixture.detectChanges();
    const emitted = vi.fn();
    component.addProduct.subscribe(emitted);

    component.addNewProduct();
    await new Promise((resolve) => setTimeout(resolve));

    expect(emitted).toHaveBeenCalledWith(
      expect.objectContaining({ quantity: 1, category: Category.A, price: 1500 * 0.045 }),
    );
  });
});
