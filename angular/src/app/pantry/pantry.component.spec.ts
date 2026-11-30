import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Pipe, PipeTransform } from '@angular/core';
import {
  ListService,
  LocalizationPipe,
  SessionStateService,
  PagedResultDto,
  PagedResultRequestDto
} from '@abp/ng.core';
import {
  Confirmation,
  ConfirmationService
} from '@abp/ng.theme.shared';
import {
  PantryService,
  PantryItemDto,
  ItemStatus
} from '../proxy/pantries';
import { PantryComponent } from './pantry.component';
import {
  Observable, Subject, of, throwError,
  startWith, switchMap
} from 'rxjs';
import {
  describe, it, expect, beforeEach, vi
} from 'vitest';

@Pipe({
  name: 'abpLocalization',
  standalone: true
})
class MockLocalizationPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

describe('PantryComponent', () => {
  let fixture: ComponentFixture<PantryComponent>;
  let component: PantryComponent;

  const item: PantryItemDto = {
    id: 'item-1',
    productName: 'Nutella',
    quantity: 2,
    unit: 'frascos',
    expirationDate: '2027-01-10',
    status: ItemStatus.Available
  };

  let refresh$: Subject<void>;

  const pantry = {
    getList: vi.fn(
      (): Observable<PagedResultDto<PantryItemDto>> =>
        of({ totalCount: 1, items: [item] })
    ),
    update: vi.fn(() => of(item)),
    markAsConsumed: vi.fn(() => of(undefined)),
    delete: vi.fn(() => of(undefined))
  };

  const confirmation = {
    warn: vi.fn(
      (): Observable<unknown> =>
        of(Confirmation.Status.confirm)
    )
  };

  beforeEach(async () => {
    vi.resetAllMocks();

    refresh$ = new Subject<void>();

    pantry.getList.mockReturnValue(
      of({ totalCount: 1, items: [item] })
    );

    pantry.update.mockReturnValue(of(item));
    pantry.markAsConsumed.mockReturnValue(of(undefined));
    pantry.delete.mockReturnValue(of(undefined));

    confirmation.warn.mockReturnValue(
      of(Confirmation.Status.confirm)
    );

    const list = {
      page: 0,
      maxResultCount: 10,

      hookToQuery: (
        query: (input: PagedResultRequestDto) =>
          Observable<PagedResultDto<PantryItemDto>>
      ) => refresh$.pipe(
        startWith(undefined),
        switchMap(() => query({
          skipCount: 0,
          maxResultCount: 10
        }))
      ),

      getWithoutPageReset: () => refresh$.next()
    };

    await TestBed.configureTestingModule({
      imports: [PantryComponent],
      providers: [
        { provide: PantryService, useValue: pantry },
        {
          provide: ConfirmationService,
          useValue: confirmation
        },
        {
          provide: SessionStateService,
          useValue: { getLanguage: () => 'es' }
        }
      ]
    })
    .overrideComponent(PantryComponent, {
      remove: {
        imports: [LocalizationPipe],
        providers: [ListService]
      },
      add: {
        imports: [MockLocalizationPipe],
        providers: [
          { provide: ListService, useValue: list }
        ]
      }
    })
    .compileComponents();

    fixture = TestBed.createComponent(PantryComponent);
    component = fixture.componentInstance;
  });

  function visible(name: string): boolean {
    return !!fixture.nativeElement.querySelector(
      `[data-testid="${name}"]`
    );
  }

  it('should show loading without showing the empty state', () => {
    const pending =
      new Subject<PagedResultDto<PantryItemDto>>();

    pantry.getList.mockReturnValue(pending);

    fixture.detectChanges();

    expect(visible('loading')).toBe(true);
    expect(visible('empty')).toBe(false);
  });

  it('should show an error and allow retrying', () => {
    pantry.getList.mockReturnValue(
      throwError(() => new Error('Unavailable'))
    );

    fixture.detectChanges();

    expect(visible('error')).toBe(true);

    pantry.getList.mockReturnValue(
      of({ totalCount: 1, items: [item] })
    );

    component.refresh();
    fixture.detectChanges();

    expect(visible('results')).toBe(true);
    expect(visible('error')).toBe(false);
  });

  it('should show the empty state when there are no items', () => {
    pantry.getList.mockReturnValue(
      of({ totalCount: 0, items: [] })
    );

    fixture.detectChanges();

    expect(visible('empty')).toBe(true);
    expect(visible('loading')).toBe(false);
  });

  it('should display pantry items', () => {
    fixture.detectChanges();

    expect(visible('results')).toBe(true);
    expect(fixture.nativeElement.textContent)
      .toContain('Nutella');
  });

  it('should communicate missing data without inventing values', () => {
    pantry.getList.mockReturnValue(of({
      totalCount: 1,
      items: [{
        ...item,
        quantity: null,
        unit: null,
        expirationDate: null
      }]
    }));

    fixture.detectChanges();

    expect(fixture.nativeElement.textContent)
      .toContain('::Pantry:Missing');
  });

  it('should reject negative quantities and invalid dates', () => {
    fixture.detectChanges();

    component.edit(item);
    component.form.controls.quantity.setValue(-1);
    component.save();

    expect(component.form.invalid).toBe(true);
    expect(pantry.update).not.toHaveBeenCalled();

    component.form.controls.quantity.setValue(2);
    component.form.controls.expirationDate
      .setValue('2026-02-30');
    component.save();

    expect(component.form.invalid).toBe(true);
    expect(pantry.update).not.toHaveBeenCalled();
  });

  it('should save valid changes using the generated proxy', () => {
    fixture.detectChanges();

    component.edit(item);
    component.form.controls.quantity.setValue(3);
    component.save();

    expect(pantry.update).toHaveBeenCalledWith(
      'item-1',
      {
        quantity: 3,
        unit: 'frascos',
        expirationDate: '2027-01-10'
      }
    );
  });

  it('should mark an item as consumed', () => {
    fixture.detectChanges();

    component.consume(item);

    expect(pantry.markAsConsumed)
      .toHaveBeenCalledWith('item-1');
  });

  it('should delete only after receiving confirmation', () => {
    const decision$ = new Subject<unknown>();
    confirmation.warn.mockReturnValue(decision$);

    fixture.detectChanges();

    component.remove(item);

    expect(confirmation.warn).toHaveBeenCalled();
    expect(pantry.delete).not.toHaveBeenCalled();

    decision$.next(Confirmation.Status.confirm);

    expect(pantry.delete)
      .toHaveBeenCalledWith('item-1');
  });

  it('should not delete when confirmation is cancelled', () => {
    confirmation.warn.mockReturnValue(of('reject'));

    fixture.detectChanges();

    component.remove(item);

    expect(confirmation.warn).toHaveBeenCalled();
    expect(pantry.delete).not.toHaveBeenCalled();
  });
});
