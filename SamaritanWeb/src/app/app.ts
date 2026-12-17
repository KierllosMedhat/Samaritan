import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { I18n } from './core/i18n';
import { NotificationsService } from './core/notifications';
import { Theme } from './core/theme';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<router-outlet />'
})
export class App {
  protected readonly i18n = inject(I18n);
  protected readonly theme = inject(Theme);
  protected readonly notifications = inject(NotificationsService);
}
