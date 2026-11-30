import type { EntityDto } from '@abp/ng.core';
import type { ItemStatus } from './item-status.enum';

export interface CreatePantryItemDto extends UpdatePantryItemDto {
  productId?: string;
}

export interface PantryItemDto extends EntityDto<string> {
  productId?: string;
  productName?: string | null;
  quantity?: number | null;
  unit?: string | null;
  expirationDate?: string | null;
  status?: ItemStatus;
}

export interface UpdatePantryItemDto {
  quantity?: number | null;
  unit?: string | null;
  expirationDate?: string | null;
}
