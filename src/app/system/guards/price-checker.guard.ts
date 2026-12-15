import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';

import { SessionService } from '../services/session.service';

export const requireShopGuard: CanActivateFn = async () => {
  const session = inject(SessionService);
  const router = inject(Router);
  await session.ensureLoaded();
  return session.isConnected ? true : router.createUrlTree(['/login']);
};

export const redirectIfConnectedGuard: CanActivateFn = async () => {
  const session = inject(SessionService);
  const router = inject(Router);
  await session.ensureLoaded();
  return session.isConnected ? router.createUrlTree(['/price-checker']) : true;
};
