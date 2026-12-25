/** One child's card on the home screen: the lines this parent picked in Profile → Baby cards. */
export interface BabyCard {
  childId: string;
  name: string;
  /** CSS color value for the card's top border. */
  color: string;
  /** "Since last" and "Last 24 h", each only when this parent picked a line for it. */
  tables: BabyCardTable[];
}

/** A small heading over its lines. */
export interface BabyCardTable {
  heading: string;
  lines: BabyCardLine[];
}

/** "Feed  1h 5m" under "Since last", or "Feeds  9" under "Last 24 h". */
export interface BabyCardLine {
  /** "Feed", "Wet", "Dirty", "Asleep" / "Awake" / "Sleep", or "Feeds", "Bottle", "Breast", ... */
  label: string;
  /** "1h 5m", "9" or "18 oz", or null if there hasn't been one yet ("Wet none"). */
  valueText: string | null;
  /** Shown in the baby's color (asleep now). */
  isHighlighted: boolean;
}
