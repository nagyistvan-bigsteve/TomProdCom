import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { AddClientComponent } from './add-client.component';
import { ClientType } from '@core/models/enums';
import { AnafService } from '@features/clients/services/anaf.service';
import { AnafCompany } from '@features/clients/utils/anaf.util';
import { NotificationService } from '@shared/utils/notification.service';

const company: AnafCompany = {
  cui: '14399840',
  name: 'DANTE INTERNATIONAL SA',
  address: 'MUNICIPIUL BUCUREŞTI, SECTOR 2, STR. GARA HERĂSTRĂU, NR.6',
  phone: '0264/123456',
  regCom: 'J2002000372404',
  vatPayer: true,
  inactive: false,
};

describe('AddClientComponent', () => {
  let component: AddClientComponent;
  let fixture: ComponentFixture<AddClientComponent>;
  let lookup: ReturnType<typeof vi.fn>;
  let notification: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    lookup = vi.fn().mockResolvedValue({ found: true, company });
    notification = { success: vi.fn(), error: vi.fn(), info: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [AddClientComponent],
      providers: [
        { provide: AnafService, useValue: { lookup } },
        { provide: NotificationService, useValue: notification },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AddClientComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const anafButton = () => fixture.debugElement.query(By.css('.anaf-btn'));

  function asCompany(code = 'RO14399840'): void {
    component.clientForm.controls.type.setValue(ClientType.PJ);
    component.clientForm.controls.code.setValue(code);
    fixture.detectChanges();
  }

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('offers the ANAF lookup only for a Romanian company', () => {
    expect(anafButton()).toBeNull(); // PF by default

    asCompany();
    expect(anafButton()).not.toBeNull();

    component.isForeignClientChange();
    fixture.detectChanges();
    expect(anafButton()).toBeNull();
  });

  it('disables the lookup while the CUI is invalid', () => {
    asCompany('RO14399841');
    expect(anafButton().nativeElement.disabled).toBe(true);

    component.clientForm.controls.code.setValue('ro 14399840');
    fixture.detectChanges();
    expect(anafButton().nativeElement.disabled).toBe(false);
  });

  it('fills the form, the first phone and TVA, and marks the form dirty', async () => {
    asCompany();
    component.clientForm.markAsPristine();

    await component.lookupAnaf();

    expect(lookup).toHaveBeenCalledWith('RO14399840');
    expect(component.clientForm.controls.name.value).toBe(company.name);
    expect(component.clientForm.controls.address.value).toBe(company.address);
    expect(component.phones.at(0).controls.phone.value).toBe('0264123456');
    expect(component.phones.at(0).controls.phone.valid).toBe(true);
    expect(component.tva()).toBe(true);
    expect(component.clientForm.dirty).toBe(true);
    expect(notification.success).toHaveBeenCalledWith('ADD_CLIENT.ANAF_FILLED', { name: company.name });
  });

  it('overwrites what the user typed with ANAF data', async () => {
    asCompany();
    component.clientForm.controls.name.setValue('Dante');
    component.phones.at(0).controls.phone.setValue('0744111222');

    await component.lookupAnaf();

    expect(component.clientForm.controls.name.value).toBe(company.name);
    expect(component.phones.at(0).controls.phone.value).toBe('0264123456');
  });

  it('clears the phone when ANAF has none, and the form asks for one', async () => {
    lookup.mockResolvedValue({ found: true, company: { ...company, phone: '' } });
    asCompany();
    component.phones.at(0).controls.phone.setValue('0744111222');

    await component.lookupAnaf();

    expect(component.phones.at(0).controls.phone.value).toBe('');
    expect(component.phones.at(0).controls.phone.hasError('required')).toBe(true);
    expect(component.phones.at(0).controls.phone.touched).toBe(true);
  });

  it('warns about an inactive company', async () => {
    lookup.mockResolvedValue({ found: true, company: { ...company, inactive: true } });
    asCompany();

    await component.lookupAnaf();

    expect(notification.error).toHaveBeenCalledWith('ADD_CLIENT.ANAF_INACTIVE', { name: company.name });
  });

  it('says so when ANAF does not know the CUI', async () => {
    lookup.mockResolvedValue({ found: false });
    asCompany();

    await component.lookupAnaf();

    expect(notification.error).toHaveBeenCalledWith('ADD_CLIENT.ANAF_NOT_FOUND');
    expect(component.clientForm.controls.name.value).toBe('');
  });

  it('leaves the form usable when ANAF is unavailable', async () => {
    lookup.mockRejectedValue(new Error('502'));
    asCompany();

    await component.lookupAnaf();

    expect(notification.error).toHaveBeenCalledWith('ADD_CLIENT.ANAF_UNAVAILABLE');
    expect(component.anafBusy()).toBe(false);
    expect(component.clientForm.controls.code.value).toBe('RO14399840');
  });
});
