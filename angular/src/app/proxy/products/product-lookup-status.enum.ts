import { mapEnumToOptions } from '@abp/ng.core';

export enum ProductLookupStatus {
  Found = 0,
  NotFound = 1,
  RateLimited = 2,
  ServiceUnavailable = 3,
}

export const productLookupStatusOptions = mapEnumToOptions(ProductLookupStatus);
