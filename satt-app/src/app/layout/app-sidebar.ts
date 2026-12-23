import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AppIconComponent } from '../shared/app-icon';

export interface NavItem {
  label: string;
  icon: string;
  path: string;
  queryParams?: Record<string, string>;
  badge?: string;
  active?: boolean;
  visible?: boolean;
  isMain?: boolean;
  children?: NavItem[];
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, AppIconComponent],
  templateUrl: './app-sidebar.html',
  styleUrl: './app-sidebar.scss',
})
export class AppSidebarComponent {
  private readonly router = inject(Router);

  @Input() sections: NavSection[] = [];
  @Input() collapsed = false;
  @Input() isLoggedIn = true;

  guideOpen = false;
  readonly expandedItems: Record<string, boolean> = {};

  @Output() sessionAction = new EventEmitter<void>();

  toggleItem(item: NavItem): void {
    this.expandedItems[item.label] = !this.isExpanded(item);
  }

  isExpanded(item: NavItem): boolean {
    if (this.expandedItems[item.label] !== undefined) {
      return this.expandedItems[item.label];
    }
    return !!item.children?.some((child) => this.router.url.startsWith(child.path));
  }
}
