import { Injectable, signal } from '@angular/core';

const storageKey = 'successful.selectedTenantId';

@Injectable({ providedIn: 'root' })
export class TenantSelectionService {
  readonly selectedTenantId = signal<string | null>(this.readInitialSelection());

  select(tenantId: string | null): void {
    this.selectedTenantId.set(tenantId);
    if (tenantId) localStorage.setItem(storageKey, tenantId);
    else localStorage.removeItem(storageKey);
  }

  private readInitialSelection(): string | null {
    try { return localStorage.getItem(storageKey); }
    catch { return null; }
  }
}
