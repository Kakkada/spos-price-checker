import type { Routes } from '@angular/router';

import { redirectIfConnectedGuard, requireShopGuard } from './system/guards/price-checker.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [redirectIfConnectedGuard],
    loadComponent: () =>
      import('./system/pages/login-setting/login-setting.page').then((m) => m.LoginSettingPage),
  },
  {
    path: 'price-checker',
    canActivate: [requireShopGuard],
    loadComponent: () =>
      import('./system/pages/price-checker/price-checker.page').then((m) => m.PriceCheckerPage),
  },
  {
    path: '',
    redirectTo: 'price-checker',
    pathMatch: 'full',
  },
  {
    path: '**',
    redirectTo: 'price-checker',
  },
];
