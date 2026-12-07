import {
  Component,
  EventEmitter,
  inject,
  Input,
  OnChanges,
  Output,
  signal,
  ChangeDetectionStrategy
} from '@angular/core';
import {
  M2_QUANTITIES,
  M2Quantities,
  Price2,
  Product,
  ProductItem,
  Stock,
} from '@core/models/models';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { FormsModule } from '@angular/forms';
import { Category, Unit_id } from '@core/models/enums';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ENTER_ANIMATION } from '@core/models/animations';
import { CommonModule } from '@angular/common';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { m2BrutQuantity, ProductUtil, unitPriceFromRow } from '@shared/utils/product.util';
import { ProductStore } from '@features/products/store/product.store';
import { ClientStore } from '@features/clients/store/client.store';
import { availableStock, stockCategoryFor } from '@shared/utils/stock.util';
import { MoneyPipe } from '@shared/pipes/money.pipe';

@Component({
  selector: 'app-selected-product',
  imports: [
    MoneyPipe,
    MatChipsModule,
    MatDividerModule,
    MatIconModule,
    MatButtonModule,
    FormsModule,
    TranslateModule,
    CommonModule,
    MatSnackBarModule,
  ],
  templateUrl: './selected-product.component.html',
  styleUrl: './selected-product.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  animations: [ENTER_ANIMATION],
})
export class SelectedProductComponent implements OnChanges {
  readonly Unit_id = Unit_id;

  @Input({ required: true }) selectedProduct: Product | undefined;
  @Output() addProduct = new EventEmitter<ProductItem>();

  selectedCategory: Category = Category.A;
  selectedPrice: Price2 | undefined;
  calculatedPrice: number = 0;
  quantity: string = '1';
  m2_quantity = signal<M2Quantities>('BRUT');
  packsNeeded: number = 0;
  extraPiecesNeeded: number = 0;
  totalPiecesNeeded: number = 0;

  readonly productStore = inject(ProductStore);
  private clientStore = inject(ClientStore);
  private snackBar = inject(MatSnackBar);
  private translateService = inject(TranslateService);
  private productUtil = inject(ProductUtil);
  private hasFocused = false;

  /**
   * The stock row the selected category books from. Read from the store on
   * every render, so the number follows a stock reload (e.g. after coming
   * back to the app) instead of staying at the value it had when picked.
   */
  get currentStock(): Stock | null {
    return this.selectedProduct ? this.gradeStock(this.selectedProduct) : null;
  }

  readonly available = availableStock;

  ngOnChanges(): void {
    this.selectedCategory = Category.A;
    this.quantity = '';
    this.hasFocused = false;
    // A product without prices must not keep the previous product's price
    this.selectedPrice = undefined;
    this.calculatedPrice = 0;
    if (this.selectedProduct) {
      this.productStore.setSelectedProduct(this.selectedProduct.id);
      this.quantity = '1';
      const prices = this.productStore.pricesForSelectedProduct();
      if (prices.length) {
        this.selectedCategory = prices.find(
          (p) => p.category_id === Category.A,
        )
          ? Category.A
          : prices[0].category_id;
        this.selectedPrice = prices.find(
          (p) => p.category_id === this.selectedCategory,
        );
      }
      this.calculatePrice();
      this.checkStock(this.selectedProduct);
    }
  }

  addNewProduct() {
    setTimeout(() => {
      if (this.selectedProduct) {
        const quantity =
          this.selectedProduct.unit_id === Unit_id.M2 ? this.totalPiecesNeeded : +this.quantity;
        // SPEC §10.1: a product without a price row cannot be sold
        const refusal = !this.selectedPrice
          ? 'SNACKBAR.PRODUCT.NO_PRICE'
          : !(quantity > 0)
            ? 'SNACKBAR.PRODUCT.QUANTITY_REQUIRED'
            : null;
        if (refusal) {
          this.translateService
            .get([refusal, 'SNACKBAR.BUTTONS.CLOSE'])
            .subscribe((translations) => {
              this.snackBar.open(
                translations[refusal],
                translations['SNACKBAR.BUTTONS.CLOSE'],
                { duration: 4500, panelClass: 'danger-snackbar' },
              );
            });
          return;
        }

        if (this.selectedProduct.unit_id !== Unit_id.M2) {
          this.addProduct.emit({
            product: this.selectedProduct,
            quantity: +this.quantity,
            price: this.calculatedPrice,
            category: this.selectedCategory,
          });
        } else {
          this.addProduct.emit({
            product: this.selectedProduct,
            quantity: m2BrutQuantity(this.selectedProduct, this.totalPiecesNeeded),
            price: this.calculatedPrice,
            packsNeeded: this.packsNeeded,
            extraPiecesNeeded: this.extraPiecesNeeded,
            category: this.selectedCategory,
          });
        }
      }
    });
  }

  /** The stock row the selected category books from (T → A, longer than 7 m → AB). */
  private gradeStock(product: Product): Stock | null {
    const grade = stockCategoryFor(product, this.selectedCategory);
    if (grade === null) return null;
    return this.productStore.stocksByProduct()[product.id]?.[grade] ?? null;
  }

  private checkStock(product: Product): void {
    const stock = this.gradeStock(product);

    if (stock && availableStock(stock) <= 0) {
      this.translateService
        .get(['SNACKBAR.PRODUCT.OUT_OF_STOCK', 'SNACKBAR.BUTTONS.CLOSE'])
        .subscribe((translations) => {
          this.snackBar.open(
            translations['SNACKBAR.PRODUCT.OUT_OF_STOCK'],
            translations['SNACKBAR.BUTTONS.CLOSE'],
            { duration: 4500, panelClass: 'danger-snackbar' },
          );
        });
    }
  }

  handleQuantityInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const cursorPos = input.selectionStart || 0;
    let value = input.value;

    // Replace comma with dot
    value = value.replace(/,/g, '.');

    // Remove everything except digits and dots
    value = value.replace(/[^\d.]/g, '');

    // Ensure only one decimal point
    const parts = value.split('.');
    if (parts.length > 2) {
      // Keep first part and first decimal part only
      value = parts[0] + '.' + parts.slice(1).join('');
    }

    // Limit to 2 decimal places (optional)
    if (parts.length === 4 && parts[1].length > 4) {
      value = parts[0] + '.' + parts[1].substring(0, 4);
    }

    // Update the value
    this.quantity = value;
    input.value = value;

    // Restore cursor position
    requestAnimationFrame(() => {
      const newCursorPos = Math.min(cursorPos, value.length);
      input.setSelectionRange(newCursorPos, newCursorPos);
    });
  }

  validateInput(): void {
    const numValue = parseFloat(this.quantity);

    if (isNaN(numValue) || numValue < 0) {
      this.quantity = '0';
    } else {
      // Keep the string value to allow typing decimals like "2."
      // Only clean it up on blur
      this.quantity = String(numValue);
    }

    this.calculatePrice();
    this.verifyStock();
  }

  clearOnFirstFocus(event: FocusEvent): void {
    if (!this.hasFocused) {
      (event.target as HTMLInputElement).value = '';
      this.hasFocused = true;
    }
  }

  onCategoryChange(): void {
    this.selectedPrice = this.productStore.pricesForSelectedProduct().find(
      (price) => price.category_id === this.selectedCategory,
    );

    this.calculatePrice();
  }

  /** Warns only: an order may book more than is available (SPEC §12). */
  verifyStock(): void {
    const stock = this.currentStock;
    if (stock && +this.quantity > availableStock(stock)) {
      this.translateService
        .get(['SNACKBAR.PRODUCT.OUT_OF_STOCK', 'SNACKBAR.BUTTONS.CLOSE'])
        .subscribe((translations) => {
          this.snackBar.open(
            translations['SNACKBAR.PRODUCT.OUT_OF_STOCK'],
            translations['SNACKBAR.BUTTONS.CLOSE'],
            { duration: 3000, panelClass: 'danger-snackbar' },
          );
        });
    }
  }

  m2_setUnit() {
    this.m2_quantity.update((current) => {
      const index = M2_QUANTITIES.indexOf(current);
      return M2_QUANTITIES[(index + 1) % M2_QUANTITIES.length];
    });
    this.calculatePrice();
  }

  private calculatePrice(): void {
    // Same unit price as the cart list (B board discount, then TVA), so the
    // line shows its real price from the moment it is added (SPEC 10.3)
    const adjustedUnitPrice = unitPriceFromRow(
      this.selectedPrice,
      this.selectedProduct!,
      this.selectedCategory,
      this.clientStore.client()?.tva ?? false,
    );
    const { price, packsNeeded, extraPiecesNeeded, totalPiecesNeeded } =
      this.productUtil.calculatePrice(
        this.selectedProduct!,
        adjustedUnitPrice,
        +this.quantity,
        this.m2_quantity(),
      );

    this.calculatedPrice = price;
    this.packsNeeded = packsNeeded;
    this.extraPiecesNeeded = extraPiecesNeeded;
    this.totalPiecesNeeded = totalPiecesNeeded;
  }
}
