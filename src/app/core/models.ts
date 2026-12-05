import { CompositeTypes, Database, Enums } from '../database/database.types';

export type TableName = keyof Database['public']['Tables'];

export type Milk = Enums<'milk'>;

export type TimelineEntryKind = Enums<'timeline_entry_kind'>;

export type BottleToSave = CompositeTypes<'bottle_to_save'>;

export type BabyToSave = CompositeTypes<'baby_to_save'>;

export type DiaperContents = Enums<'diaper_contents'>;

export type DiaperChangeToSave = CompositeTypes<'diaper_change_to_save'>;

export interface UnsavedBreastfeed {
  childId: string;
  unsavedStartedAt: string | null;
  unsavedMinutes: number;
}

export type ChildColorName = 'blue' | 'pink' | 'gold' | 'peach' | 'lavender';

export interface ChildNameAndColor {
  name: string;
  color: string;
}

export type Appearance = Enums<'appearance'>;
