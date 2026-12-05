import { Appearance } from '../../core/models';
import { Choice } from '../../shared/controls/choice-chips';

/** The Appearance options, in the order they're shown. */
export const APPEARANCE_CHOICES: Choice<Appearance>[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];
