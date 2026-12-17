import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './core/auth';
import { Shell } from './layout/shell';

export const routes: Routes = [
  { path: 'login', title: 'Sign in · Samaritan', loadComponent: () => import('./pages/login').then(m => m.Login) },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    children: [
      { path: '', title: 'Overview · Samaritan', loadComponent: () => import('./pages/dashboard').then(m => m.Dashboard) },
      { path: 'requests', title: 'Requests · Samaritan', loadComponent: () => import('./pages/requests').then(m => m.Requests) },
      { path: 'requests/new', title: 'New request · Samaritan', loadComponent: () => import('./pages/request-form').then(m => m.RequestForm) },
      { path: 'requests/:id', title: 'Request details · Samaritan', loadComponent: () => import('./pages/request-detail').then(m => m.RequestDetail) },
      ...['patients', 'donors', 'companions'].map(kind => ({
        path: kind,
        title: `${kind[0].toUpperCase()}${kind.slice(1)} · Samaritan`,
        data: { kind },
        loadComponent: () => import('./pages/directory').then(m => m.Directory)
      })),
      { path: 'calls', title: 'Call history · Samaritan', loadComponent: () => import('./pages/calls').then(m => m.Calls) },
      { path: 'notifications', title: 'Alerts · Samaritan', loadComponent: () => import('./pages/notifications').then(m => m.NotificationsPage) },
      { path: 'team', canActivate: [adminGuard], title: 'Servants · Samaritan', loadComponent: () => import('./pages/team').then(m => m.Team) },
    ]
  },
  { path: '**', redirectTo: '' }
];
