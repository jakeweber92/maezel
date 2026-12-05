import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Session } from '@supabase/supabase-js';
import { HouseholdService } from './household.service';
import { AuthService } from './auth.service';

// inject() must run before the first await (it only works synchronously in the guard's injection context).

/** Only signed-in users reach the app. */
export const authGuard: CanActivateFn = async () => {
  const authService: AuthService = inject(AuthService);
  const router: Router = inject(Router);
  const session: Session | null = await authService.getSession();
  return session ? true : router.createUrlTree(['/login']);
};

/** Signed-in users skip the login page. */
export const guestGuard: CanActivateFn = async () => {
  const authService: AuthService = inject(AuthService);
  const router: Router = inject(Router);
  const session: Session | null = await authService.getSession();
  return session ? router.createUrlTree(['/']) : true;
};

// The household guards run next to authGuard; signed out, they let it send the user to /login.

/** Signed-in users without a household create or join one first. */
export const householdMemberGuard: CanActivateFn = async () => {
  const authService: AuthService = inject(AuthService);
  const householdService: HouseholdService = inject(HouseholdService);
  const router: Router = inject(Router);
  const session: Session | null = await authService.getSession();
  if (!session) return true;
  try {
    const hasHousehold: boolean = await householdService.getHasHousehold();
    return hasHousehold ? true : router.createUrlTree(['/welcome']);
  } catch {
    return true; // offline: Home shows the error and pull to refresh
  }
};

/** Signed in with an invite link opened on this phone: finish the invite first. */
export const inviteLinkGuard: CanActivateFn = () => {
  const householdService: HouseholdService = inject(HouseholdService);
  const router: Router = inject(Router);
  const inviteCode: string | null = householdService.invitedCode();
  return inviteCode ? router.createUrlTree(['/join', inviteCode]) : true;
};

/** Users who already have a household skip the welcome page. */
export const needsHouseholdGuard: CanActivateFn = async () => {
  const authService: AuthService = inject(AuthService);
  const householdService: HouseholdService = inject(HouseholdService);
  const router: Router = inject(Router);
  const session: Session | null = await authService.getSession();
  if (!session) return true;
  try {
    const hasHousehold: boolean = await householdService.getHasHousehold();
    return hasHousehold ? router.createUrlTree(['/']) : true;
  } catch {
    return true;
  }
};
