import { mapEnumToOptions } from '@abp/ng.core';

export enum ItemStatus {
  Available = 1,
  Consumed = 2,
}

export const itemStatusOptions = mapEnumToOptions(ItemStatus);
