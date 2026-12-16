/** One child's card on the home screen: the lines this parent picked in Profile → Baby cards. */
export interface BabyCard {
  childId: string;
  name: string;
  /** CSS color value for the card's top border. */
  color: string;
  lines: BabyCardLine[];
}

/** "Feed  1h 5m" or "Wet  40m", under "Since last". */
export interface BabyCardLine {
  /** "Feed", "Wet", "Dirty", or "Asleep" / "Awake" / "Sleep" */
  label: string;
  /** "1h 5m", or null if there hasn't been one yet ("Wet none"). */
  timeSinceText: string | null;
  /** Shown in the baby's color (asleep now). */
  isHighlighted: boolean;
}
