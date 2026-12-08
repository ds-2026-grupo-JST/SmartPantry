import type { EntityDto } from '@abp/ng.core';
import type { ProductLookupStatus } from './product-lookup-status.enum';

export interface CreateProductDto {
  barcode: string;
  name: string;
  brand?: string | null;
}

export interface GetProductByBarcodeInput {
  barcode: string;
}

export interface ProductDto extends EntityDto<string> {
  barcode?: string;
  name?: string;
  brand?: string | null;
}

export interface ProductLookupResultDto {
  status?: ProductLookupStatus;
  barcode?: string;
  name?: string | null;
  brand?: string | null;
  imageUrl?: string | null;
}

export interface UpdateProductDto {
  name: string;
  brand?: string | null;
}
