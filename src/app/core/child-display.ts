import { getBreastfeedMinutes } from './breastfeed.service';
import { ChildColorName, ChildNameAndColor, DiaperContents, Milk } from './models';
import { ChildRow, TimelineEntryRow } from '../database/database-rows';
import { ColorChoice } from '../shared/controls/color-picker';

const MILK_LABEL: Record<Milk, string> = { formula: 'Formula', breast_milk: 'Breast milk' };

const DIAPER_CONTENTS_TEXT: Record<DiaperContents, string> = {
  pee: 'wet diaper',
  poop: 'dirty diaper',
  both: 'wet and dirty diaper',
};

export function describeFeed(row: TimelineEntryRow): string {
  if (row.bottle_feeds) {
    return describeBottle(row.bottle_feeds.oz, row.bottle_feeds.milk);
  }
  if (row.breastfeeds) {
    return describeBreastfeed(getBreastfeedMinutes(row.happened_at, row.breastfeeds, Date.now()));
  }
  return '';
}

/** "3 oz breast milk" */
export function describeBottle(oz: number, milk: Milk): string {
  return `${oz} oz ${MILK_LABEL[milk].toLowerCase()}`;
}

/** "Breastfed 14 min" */
export function describeBreastfeed(minutes: number): string {
  return `Breastfed ${minutes} min`;
}

/** "wet and dirty diaper" */
export function describeDiaperChange(contents: DiaperContents): string {
  return DIAPER_CONTENTS_TEXT[contents];
}

/** "Both" for twins, "All" for more, as in "Start Both". */
export function getAllChildrenWord(count: number): string {
  if (count === 2) return 'Both';
  return 'All';
}

/** A form's Save: "Save Selected" when there are switches to pick babies with, else "Save". */
export function getSaveLabel(hasIncludeSwitches: boolean): string {
  if (hasIncludeSwitches) return 'Save Selected';
  return 'Save';
}

/** "Baby A", "Baby A and Baby B", "Baby A, Baby B and Baby C" */
export function joinNames(names: string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join('');
}

/** Slot letter: 1 -> "A", 2 -> "B". */
export function getSlotLetter(slot: number): string {
  return String.fromCharCode(64 + slot);
}

export function getChildSlotLetter(child: ChildRow): string {
  return getSlotLetter(child.slot);
}

/** The colors a baby can have, in the order they're offered (and handed out to new babies). */
export const CHILD_COLOR_NAMES: ChildColorName[] = ['blue', 'pink', 'gold', 'peach', 'lavender'];

/** Each color's name as shown to parents. */
export const CHILD_COLOR_LABELS: Record<ChildColorName, string> = {
  blue: 'Blue',
  pink: 'Pink',
  gold: 'Gold',
  peach: 'Peach',
  lavender: 'Lavender',
};

export const MAXIMUM_BABIES: number = 4;

/** The slot after the highest one taken (1 when there are none). */
export function getNextSlot(slots: number[]): number {
  return Math.max(0, ...slots) + 1;
}

/** A new baby's starting name and color: "Baby C" in the third color for slot 3. */
export function getNewBabyNameAndColor(slot: number): ChildNameAndColor {
  return {
    name: `Baby ${getSlotLetter(slot)}`,
    color: CHILD_COLOR_NAMES[(slot - 1) % CHILD_COLOR_NAMES.length],
  };
}

/** The colors a baby can have, as swatches for the color picker. */
export const CHILD_COLOR_CHOICES: ColorChoice[] = CHILD_COLOR_NAMES.map(
  (colorName: ChildColorName): ColorChoice => ({
    id: colorName,
    label: CHILD_COLOR_LABELS[colorName],
    color: `var(--child-${colorName})`,
  }),
);

/** Older names still stored in `children.color`, and the color each one is now. */
const OLD_CHILD_COLOR_NAMES: Record<string, ChildColorName> = { amber: 'gold', yellow: 'gold' };

/** Values for a child's CSS custom properties: --c (`color`), --c-rgb (`rgb`) and --c-soft (`soft`). */
export interface ChildColors {
  color: string;
  /** The color as "59, 125, 216", which Ionic needs for the custom "child" color. */
  rgb: string;
  soft: string;
}

/**
 * The name of a child's color: `children.color` when it's one of the color names, otherwise one by
 * position (blue, pink, gold, ...). Null when `children.color` is a hex color.
 */
export function getChildColorName(child: ChildRow, index: number): ChildColorName | null {
  const color: string = child.color?.trim().toLowerCase() ?? '';
  if (color.startsWith('#')) return null;
  if (CHILD_COLOR_NAMES.includes(color as ChildColorName)) return color as ChildColorName;
  return OLD_CHILD_COLOR_NAMES[color] ?? CHILD_COLOR_NAMES[index % CHILD_COLOR_NAMES.length];
}

/** getChildColors, for a baby shown apart from the others (e.g. only Baby B, editing their entry). */
export function getChildColorsInHousehold(
  child: ChildRow,
  householdChildren: ChildRow[],
): ChildColors {
  const index: number = householdChildren.findIndex(
    (householdChild: ChildRow) => householdChild.id === child.id,
  );
  return getChildColors(child, index);
}

/**
 * A child's color as values for the CSS custom properties --c / --c-soft. `children.color` is a
 * color name (see `getChildColorName`) or a hex color.
 */
export function getChildColors(child: ChildRow, index: number): ChildColors {
  const colorName: ChildColorName | null = getChildColorName(child, index);
  if (colorName === null) {
    const color: string = child.color?.trim() ?? '';
    return {
      color,
      rgb: getRgbFromHex(color),
      soft: `color-mix(in srgb, ${color} 16%, var(--card))`,
    };
  }
  return {
    color: `var(--child-${colorName})`,
    rgb: `var(--child-${colorName}-rgb)`,
    soft: `var(--child-${colorName}-soft)`,
  };
}

/** "#3b7dd8" (or "#38d") -> "59, 125, 216". */
function getRgbFromHex(hex: string): string {
  const digits: string = hex.slice(1);
  const fullDigits: string =
    digits.length === 3 ? [...digits].map((digit: string) => digit + digit).join('') : digits;
  const red: number = parseInt(fullDigits.slice(0, 2), 16);
  const green: number = parseInt(fullDigits.slice(2, 4), 16);
  const blue: number = parseInt(fullDigits.slice(4, 6), 16);
  return `${red}, ${green}, ${blue}`;
}
