/** The babies' names and colors as typed or picked on the Household page. */
export interface HouseholdPageFormModel {
  babies: HouseholdBabyEntry[];
}

export interface HouseholdBabyEntry {
  childId: string;
  name: string;
  /** A color name (see CHILD_COLOR_NAMES), or the hex color the child already had. */
  color: string;
}
