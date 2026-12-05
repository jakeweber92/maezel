import { inject, Injectable } from '@angular/core';
import { AlertController } from '@ionic/angular/alert-controller';

/** What to ask in a confirm dialog. */
export interface ConfirmQuestion {
  /** The question, e.g. "Delete this entry?". */
  header: string;
  /** More detail under it, e.g. "This can't be undone." */
  message: string;
  /** The button that goes ahead, e.g. "Delete" (shown as destructive). */
  confirmText: string;
}

/** A question with a few ways to go ahead, as well as Cancel. */
export interface ChoiceQuestion {
  header: string;
  message: string;
  /** One button each, e.g. ["Save Baby B", "Finish both"]. */
  choices: string[];
}

/**
 * "Are you sure?" before something that can't be undone (deleting an entry, discarding a feed),
 * as Ionic's native alert: iPhone-style on iPhones, Android-style on Android.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmDialog {
  private readonly alertController: AlertController = inject(AlertController);

  /** Resolves true if they tapped the confirm button, false on Cancel or a tap outside. */
  async ask(question: ConfirmQuestion): Promise<boolean> {
    const alert: HTMLIonAlertElement = await this.alertController.create({
      header: question.header,
      message: question.message,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: question.confirmText, role: 'destructive' },
      ],
    });
    await alert.present();
    const { role }: { role?: string } = await alert.onDidDismiss();
    return role === 'destructive';
  }

  /** Resolves the choice they tapped, or null on Cancel or a tap outside. */
  async askChoice(question: ChoiceQuestion): Promise<string | null> {
    const alert: HTMLIonAlertElement = await this.alertController.create({
      header: question.header,
      message: question.message,
      buttons: [
        ...question.choices.map((choice: string): { text: string; role: string } => ({
          text: choice,
          role: choice,
        })),
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await alert.present();
    const { role }: { role?: string } = await alert.onDidDismiss();
    return role && question.choices.includes(role) ? role : null;
  }
}
