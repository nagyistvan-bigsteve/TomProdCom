import { Component, DestroyRef, effect, inject, Input, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Client } from '@core/models/models';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { CommonModule } from '@angular/common';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { ClientType } from '@core/models/enums';
import { MatIconModule } from '@angular/material/icon';
import { MatOptionModule } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { ENTER_ANIMATION } from '@core/models/animations';
import { Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { cuiValidator, isValidCui, normalizeCui } from '@core/guards/cuiValidator';
import { uniqueClientCodeValidator } from '@features/clients/validators/unique-client-code.validator';
import { ClientStore } from '@features/clients/store/client.store';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AnafService } from '@features/clients/services/anaf.service';
import { anafPrefill, CLIENT_PHONE_PATTERN } from '@features/clients/utils/anaf.util';
import { NotificationService } from '@shared/utils/notification.service';

interface PhoneFormGroup extends FormGroup<{
  phone: FormControl<string>;
  label: FormControl<string>;
}> {
  _uniqueId?: number;
}

@Component({
  selector: 'app-add-client',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatSnackBarModule,
    MatFormFieldModule,
    MatCardModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatOptionModule,
    MatSelectModule,
    TranslateModule,
    MatCheckboxModule,
    MatTooltipModule,
    FormsModule,
  ],
  templateUrl: './add-client.component.html',
  styleUrl: './add-client.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  animations: [ENTER_ANIMATION],
})
export class AddClientComponent {
  readonly ClientType = ClientType;

  @Input() withoutForwardButton: boolean = false;

  readonly clientStore = inject(ClientStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly anafService = inject(AnafService);
  private readonly notification = inject(NotificationService);

  private phoneIdCounter = 0;

  clientForm = new FormGroup({
    name: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    type: new FormControl<ClientType>(ClientType.PF, {
      nonNullable: true,
      validators: [Validators.required],
    }),
    phones: new FormArray<PhoneFormGroup>([]),
    address: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    code: new FormControl<string>('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(/^\d{13}$/),
        uniqueClientCodeValidator(this.clientStore),
      ],
    }),
    other_details: new FormControl<string>('', { nonNullable: false }),
  });

  isForeignClient = signal(false);
  tva = signal(false);
  anafBusy = signal(false);

  clientTypes = Object.values(ClientType).filter(
    (value) => typeof value === 'number',
  );

  get phones(): FormArray<PhoneFormGroup> {
    return this.clientForm.get('phones') as FormArray<PhoneFormGroup>;
  }

  constructor() {
    // Setup type change validation
    this.setupTypeValidation();

    // Sync form with selected client from store
    effect(() => {
      const client = this.clientStore.client();

      if (client) {
        this.loadClientData(client);
        this.setTypeValidation(this.clientForm.get('type')?.value!);
      } else {
        this.resetForm();
      }
    });
  }

  private loadClientData(client: Client): void {
    // Clear existing phone fields
    while (this.phones.length > 0) {
      this.phones.removeAt(0);
    }

    this.tva.set(client.tva);

    // Populate form with client data
    this.clientForm.patchValue(
      {
        name: client.name,
        type: client.type,
        address: client.address ?? '',
        code: client.code ?? '',
        other_details: client.other_details ?? '',
      },
      { emitEvent: false },
    );

    // Add phone fields from client
    if (client.client_phones && client.client_phones.length > 0) {
      client.client_phones.forEach((phone) => {
        this.addPhoneField(phone.phone, phone.label);
      });
    } else {
      // If no phones, add one empty field
      this.addPhoneField();
    }
  }

  isForeignClientChange(): void {
    this.isForeignClient.set(!this.isForeignClient());

    this.setTypeValidation(this.clientForm.get('type')?.value!);
  }

  private setupTypeValidation(): void {
    this.clientForm
      .get('type')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((typeValue) => {
        this.setTypeValidation(typeValue);
      });
  }

  private setTypeValidation(clientType: ClientType): void {
    const codeControl = this.clientForm.get('code');

    if (this.isForeignClient()) {
      codeControl?.setValidators([
        Validators.required,
        uniqueClientCodeValidator(this.clientStore),
      ]);
    } else {
      if (clientType === ClientType.PF) {
        codeControl?.setValidators([
          Validators.required,
          Validators.pattern(/^\d{13}$/),
          uniqueClientCodeValidator(this.clientStore),
        ]);
      } else {
        codeControl?.setValidators([
          Validators.required,
          cuiValidator(),
          uniqueClientCodeValidator(this.clientStore),
        ]);
      }
    }

    if (this.clientStore.client()) {
      this.clientForm.markAllAsTouched();
    }
    codeControl?.updateValueAndValidity();
  }

  addPhoneField(phone: string = '', label: string = ''): void {
    const phoneGroup = new FormGroup({
      label: new FormControl<string>(label, {
        nonNullable: true,
        validators: [],
      }),
      phone: new FormControl<string>(phone, {
        nonNullable: true,
        validators: [
          Validators.required,
          Validators.pattern(CLIENT_PHONE_PATTERN),
        ],
      }),
    }) as PhoneFormGroup;

    // Add unique ID for tracking
    phoneGroup._uniqueId = this.phoneIdCounter++;

    this.phones.push(phoneGroup);
    this.clientForm.markAsDirty();
  }

  removePhoneField(index: number): void {
    if (this.phones.length > 1) {
      this.phones.removeAt(index);
    } else {
      // If it's the last one, just reset it instead of removing
      this.phones.at(0).reset({ label: '', phone: '' });
    }

    this.clientForm.markAsDirty();
  }

  // Track by function for @for loop
  trackByPhoneId(index: number, item: PhoneFormGroup): number {
    return item._uniqueId ?? index;
  }

  resetForm(): void {
    // Clear all phone fields
    while (this.phones.length > 0) {
      this.phones.removeAt(0);
    }

    // Reset the form
    this.clientForm.reset(
      {
        name: '',
        type: ClientType.PF,
        address: '',
        code: '',
        other_details: '',
      },
      { emitEvent: false },
    );

    // Add one empty phone field
    this.addPhoneField();
  }

  /** The ANAF lookup is offered for Romanian companies only (no public register for a CNP). */
  get showAnafLookup(): boolean {
    return (
      this.clientForm.controls.type.value === ClientType.PJ &&
      !this.isForeignClient()
    );
  }

  get canLookupAnaf(): boolean {
    return !this.anafBusy() && isValidCui(this.clientForm.controls.code.value ?? '');
  }

  /**
   * Replaces name, address, first phone and TVA with ANAF's data (SPEC.md §6.2);
   * a field ANAF has no value for is cleared. Optional: when ANAF is down the
   * form is left as it is and the user keeps typing by hand.
   */
  async lookupAnaf(): Promise<void> {
    if (!this.canLookupAnaf) return;

    this.anafBusy.set(true);
    try {
      const result = await this.anafService.lookup(this.clientForm.controls.code.value);

      if (!result?.found) {
        this.notification.error('ADD_CLIENT.ANAF_NOT_FOUND');
        return;
      }

      const { company } = result;
      if (this.phones.length === 0) this.addPhoneField();
      const firstPhone = this.phones.at(0).controls.phone;

      const patch = anafPrefill(
        {
          name: this.clientForm.controls.name.value,
          address: this.clientForm.controls.address.value,
          phone: firstPhone.value,
          tva: this.tva(),
        },
        company,
      );

      const apply = (control: FormControl<string>, value: string | undefined) => {
        if (value === undefined) return;
        control.setValue(value);
        // A field ANAF left empty shows its "required" error right away
        if (!value) control.markAsTouched();
      };
      apply(this.clientForm.controls.name, patch.name);
      apply(this.clientForm.controls.address, patch.address);
      apply(firstPhone, patch.phone);
      if (patch.tva !== undefined) this.tva.set(patch.tva);

      const changed = Object.keys(patch).length > 0;
      if (changed) this.clientForm.markAsDirty();

      if (company.inactive) {
        this.notification.error('ADD_CLIENT.ANAF_INACTIVE', { name: company.name });
      } else if (changed) {
        this.notification.success('ADD_CLIENT.ANAF_FILLED', { name: company.name });
      } else {
        this.notification.info('ADD_CLIENT.ANAF_NOTHING_TO_FILL', { name: company.name });
      }
    } catch {
      this.notification.error('ADD_CLIENT.ANAF_UNAVAILABLE');
    } finally {
      this.anafBusy.set(false);
    }
  }

  toOfferOverview(): void {
    this.router.navigate(['offer/overview']);
  }

  addOrUpdateClient(): void {
    if (this.clientForm.valid) {
      const formValue = this.clientForm.getRawValue();
      const currentClient = this.clientStore.client();

      const client: Client = {
        id: currentClient?.id || 0,
        name: formValue.name,
        type: formValue.type,
        tva: formValue.type === ClientType.PJ ? this.tva() : false,
        address: formValue.address || null,
        code:
          (formValue.type === ClientType.PJ && !this.isForeignClient()
            ? normalizeCui(formValue.code ?? '')
            : formValue.code) || null,
        other_details: formValue.other_details || null,
        client_phones: formValue.phones
          .filter((p) => p.phone)
          .map((p, index) => ({
            id: currentClient?.client_phones?.[index]?.id ?? 0,
            client_id: currentClient?.id || 0,
            phone: p.phone,
            label: p.label,
          })),
      };

      this.clientForm.markAsPristine();
      if (currentClient) {
        this.clientStore.updateClient(client);
      } else {
        this.clientStore.addClient(client);
      }
    }
  }
}
