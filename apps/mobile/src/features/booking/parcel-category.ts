import type { ComponentType } from 'react';
import {
  Cookie,
  CookingPot,
  DeviceMobile,
  FileText,
  Handbag,
  Package,
  Pill,
  PuzzlePiece,
  Sparkle,
  TShirt,
  type IconProps,
} from 'phosphor-react-native';
import type { components } from '@/generated/api';

export type ParcelCategory = components['schemas']['ParcelContentCategory'];

/** The one mapping from the backend's ParcelContentCategory to what the shopper reads. */
export const parcelCategories: readonly {
  key: ParcelCategory;
  label: string;
  Icon: ComponentType<IconProps>;
}[] = [
  { key: 'documents', label: 'Documents', Icon: FileText },
  { key: 'clothing_accessories', label: 'Clothing', Icon: TShirt },
  { key: 'shoes_bags', label: 'Shoes & bags', Icon: Handbag },
  { key: 'electronics_gadgets', label: 'Electronics', Icon: DeviceMobile },
  { key: 'beauty_personal_care', label: 'Beauty & care', Icon: Sparkle },
  { key: 'health_supplements', label: 'Health', Icon: Pill },
  { key: 'home_kitchen', label: 'Home & kitchen', Icon: CookingPot },
  { key: 'toys_books_hobbies', label: 'Toys & books', Icon: PuzzlePiece },
  { key: 'packaged_food_drinks', label: 'Food & drinks', Icon: Cookie },
  { key: 'other', label: 'Other', Icon: Package },
];

export const categoryValues = parcelCategories.map((c) => c.key) as [
  ParcelCategory,
  ...ParcelCategory[],
];

/** Legacy parcels carry no category, and an unknown value must never leak the enum name. */
export function parcelCategory(value: string | null | undefined) {
  return (
    parcelCategories.find((c) => c.key === value) ?? {
      key: null,
      label: 'Not specified',
      Icon: Package,
    }
  );
}
