import { Routes } from '@angular/router';
import {
  authGuard,
  guestGuard,
  householdMemberGuard,
  inviteLinkGuard,
  needsHouseholdGuard,
} from './core/route-guards';

export const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard, inviteLinkGuard, householdMemberGuard],
    loadComponent: () => import('./home/home').then((m: typeof import('./home/home')) => m.Home),
  },
  {
    path: 'analytics',
    canActivate: [authGuard, inviteLinkGuard, householdMemberGuard],
    loadComponent: () =>
      import('./analytics/analytics').then(
        (m: typeof import('./analytics/analytics')) => m.Analytics,
      ),
  },
  {
    path: 'welcome',
    canActivate: [authGuard, needsHouseholdGuard],
    loadComponent: () =>
      import('./welcome/welcome').then((m: typeof import('./welcome/welcome')) => m.Welcome),
  },
  {
    // An invite link. No guard: signed out, it offers Create account and Sign in.
    path: 'join/:inviteCode',
    loadComponent: () => import('./join/join').then((m: typeof import('./join/join')) => m.Join),
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./login/login').then((m: typeof import('./login/login')) => m.Login),
  },
  {
    path: 'sign-up',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./sign-up/sign-up').then((m: typeof import('./sign-up/sign-up')) => m.SignUp),
  },
  {
    path: 'verify-email',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./verify-email/verify-email').then(
        (m: typeof import('./verify-email/verify-email')) => m.VerifyEmail,
      ),
  },
  {
    // Forgot password, signed out. Signed in, Profile's Change password page is used instead.
    path: 'reset-password',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./reset-password/reset-password').then(
        (m: typeof import('./reset-password/reset-password')) => m.ResetPassword,
      ),
  },
  {
    path: 'privacy',
    loadComponent: () =>
      import('./legal/privacy-policy/privacy-policy').then(
        (m: typeof import('./legal/privacy-policy/privacy-policy')) => m.PrivacyPolicy,
      ),
  },
  {
    path: 'terms',
    loadComponent: () =>
      import('./legal/terms-of-use/terms-of-use').then(
        (m: typeof import('./legal/terms-of-use/terms-of-use')) => m.TermsOfUse,
      ),
  },
  { path: '**', redirectTo: '' },
];
