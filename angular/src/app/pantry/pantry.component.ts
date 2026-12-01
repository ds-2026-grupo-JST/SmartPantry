import {
  Component, DestroyRef, OnInit, inject, signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl, FormBuilder, ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ListService, LocalizationPipe, SessionStateService
} from '@abp/ng.core';
import {
  Confirmation, ConfirmationService
} from '@abp/ng.theme.shared';
import {
  PantryService, PantryItemDto, ItemStatus
} from '../proxy/pantries';
import { EMPTY, catchError, finalize, take } from 'rxjs';

@Component({
  selector: 'app-pantry',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    LocalizationPipe
  ],
  providers: [ListService],
  templateUrl: './pantry.component.html',
  styleUrl: './pantry.component.scss'
})
export class PantryComponent implements OnInit {
  readonly list = inject(ListService);
  private readonly pantry = inject(PantryService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionStateService);

  readonly ItemStatus = ItemStatus;

  readonly items = signal<PantryItemDto[]>([]);
  readonly total = signal(0);
  readonly state = signal<'loading' | 'error' | 'success'>('loading');
  readonly busy = signal(false);
  readonly editing = signal<PantryItemDto | null>(null);
  readonly actionError = signal(false);

  readonly form = this.fb.group({
    quantity: this.fb.control<number | null>(null, [
      Validators.min(0),
      Validators.max(999999999999.99)
    ]),
    unit: this.fb.control('', [
      Validators.maxLength(32)
    ]),
    expirationDate: this.fb.control('', [
      (control: AbstractControl) => {
        const value = control.value;
        if (!value) return null;

        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          return { invalidDate: true };
        }

        const date = new Date(value + 'T00:00:00Z');

        return Number.isNaN(date.getTime()) ||
          date.toISOString().slice(0, 10) !== value ||
          value.startsWith('0000')
          ? { invalidDate: true }
          : null;
      }
    ])
  });

  ngOnInit(): void {
    this.list.maxResultCount = 10;

    this.list.hookToQuery<PantryItemDto>(query => {
      this.state.set('loading');

      return this.pantry.getList(query, {
        skipHandleError: true
      }).pipe(
        catchError(() => {
          this.state.set('error');
          return EMPTY;
        })
      );
    })
    .pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe(result => {
      this.items.set(result.items ?? []);
      this.total.set(result.totalCount ?? 0);
      this.state.set('success');
    });
  }

  refresh(): void {
    this.state.set('loading');
    this.list.getWithoutPageReset();
  }

  previousPage(): void {
    if (this.list.page > 0) {
      this.state.set('loading');
      this.list.page--;
    }
  }

  nextPage(): void {
    if ((this.list.page + 1) * this.list.maxResultCount < this.total()) {
      this.state.set('loading');
      this.list.page++;
    }
  }

  edit(item: PantryItemDto): void {
    this.actionError.set(false);
    this.editing.set(item);

    this.form.reset({
      quantity: item.quantity ?? null,
      unit: item.unit ?? '',
      expirationDate: item.expirationDate?.slice(0, 10) ?? ''
    });
  }

  cancelEdit(): void {
    this.editing.set(null);
    this.actionError.set(false);
  }

  save(): void {
    const item = this.editing();

    this.form.markAllAsTouched();

    if (!item?.id || this.form.invalid || this.busy()) {
      return;
    }

    const value = this.form.getRawValue();

    this.busy.set(true);
    this.actionError.set(false);

    this.pantry.update(item.id, {
      quantity: value.quantity,
      unit: value.unit?.trim() || null,
      expirationDate: value.expirationDate || null
    })
    .pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false))
    )
    .subscribe({
      next: () => {
        this.editing.set(null);
        this.refresh();
      },
      error: () => this.actionError.set(true)
    });
  }

  consume(item: PantryItemDto): void {
    if (!item.id || this.busy() ||
        item.status === ItemStatus.Consumed) return;

    this.busy.set(true);
    this.actionError.set(false);

    this.pantry.markAsConsumed(item.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false))
      )
      .subscribe({
        next: () => this.refresh(),
        error: () => this.actionError.set(true)
      });
  }

  remove(item: PantryItemDto): void {
    if (!item.id || this.busy()) return;

    const id = item.id;

    this.confirmation.warn(
      '::Pantry:DeleteMessage',
      '::Pantry:DeleteTitle',
      {
        yesText: '::Pantry:Delete',
        cancelText: '::Pantry:Cancel'
      }
    )
    .pipe(
      take(1),
      takeUntilDestroyed(this.destroyRef)
    )
    .subscribe(status => {
      if (status !== Confirmation.Status.confirm) return;

      this.busy.set(true);
      this.actionError.set(false);

      this.pantry.delete(id)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.busy.set(false))
        )
        .subscribe({
          next: () => {
            if (this.items().length === 1 && this.list.page > 0) {
              this.previousPage();
            } else {
              this.refresh();
            }
          },
          error: () => this.actionError.set(true)
        });
    });
  }

  formatDate(value: string): string {
    return new Intl.DateTimeFormat(
      this.session.getLanguage() || 'en',
      {
        dateStyle: 'medium',
        timeZone: 'UTC'
      }
    ).format(new Date(value.slice(0, 10) + 'T00:00:00Z'));
  }

  expirationKey(item: PantryItemDto): string | null {
    if (!item.expirationDate ||
        item.status !== ItemStatus.Available) return null;

    const today = new Date().toISOString().slice(0, 10);
    const date = item.expirationDate.slice(0, 10);

    const days = (
      Date.parse(date) - Date.parse(today)
    ) / 86400000;

    if (days < 0) return '::Pantry:Expired';
    if (days <= 3) return '::Pantry:ExpiringSoon';

    return null;
  }
}
