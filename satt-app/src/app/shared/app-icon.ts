import { Component, Input } from '@angular/core';

const iconPaths: Record<string, string> = {
  home: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z',
  /*home: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z',*/
  'file-edit': 'M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6M13 3v6h6M13 3l6 6m-5 8 5-5 2 2-5 5-3 1z',
  file: 'M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10zM13 3v7h7M8 14h8M8 18h6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0',
  users: 'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M3 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M16 3.2a4 4 0 0 1 0 7.6M18 15a4 4 0 0 1 3 4v2',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M19.4 15l1.5 1.1-1.5 2.6-1.8-.7a8 8 0 0 1-1.6.9l-.3 2h-3l-.3-2a8 8 0 0 1-1.6-.9l-1.8.7-1.5-2.6L7 15a8 8 0 0 1 0-2l-1.5-1.1L7 9.3l1.8.7a8 8 0 0 1 1.6-.9l.3-2h3l.3 2a8 8 0 0 1 1.6.9l1.8-.7 1.5 2.6L19.4 13a8 8 0 0 1 0 2z',
  research: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13M16 16l5 5M8 10h5M10.5 7.5v5',
  campus: 'M3 9l9-6 9 6M5 10v9M9 10v9M15 10v9M19 10v9M3 21h18M2 10h20',
  school: 'M2 9l10-6 10 6-10 6zM6 12v5c3.5 3 8.5 3 12 0v-5M22 9v7',
  review: 'M8 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2M8 3h4v4H8zM7 12h5M7 16h4M15 12l2 2 4-5',
  clipboard: 'M5 4h14v17H5zM9 4V2h6v2M8 10h8M8 14h8M8 18h5',
  presentation: 'M3 4h18v13H3zM12 17v4M8 21h8M7 13l4-4 3 3 3-5',
  award: 'M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10M8.5 12l-1 9 4.5-2 4.5 2-1-9',
  folder: 'M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  inbox: 'M4 4h16v16H4zM4 13h5l1.5 3h3L15 13h5M8 8h8',
  book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5zM4 6h16M8 10h8M8 14h6',
  logout: 'M10 17l5-5-5-5M15 12H3M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6',
  chevron: 'm6 9 6 6 6-6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
};

@Component({
  selector: 'app-icon',
  standalone: true,
  template: '<svg xmlns="http://www.w3.org/2000/svg" [attr.width]="size" [attr.height]="size" viewBox="0 0 24 24" fill="none" stroke="#53565a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="path" /></svg>',
  styles: [':host { display: inline-flex; flex: 0 0 auto; align-items: center; justify-content: center; width: max-content; line-height: 0; color: inherit; } svg { display: block; flex: 0 0 auto; max-width: none; }'],
})
export class AppIconComponent {
  @Input() name = '';
  @Input() size = 20;

  get path(): string {
    return iconPaths[this.name] ?? 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16';
  }
}
