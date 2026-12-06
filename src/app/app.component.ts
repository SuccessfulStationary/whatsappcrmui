import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApiService, TenantApiService } from './api.services';
import { Contact, CreateTenantRequest, CreatedTenant, Inbox, PhoneHealth, Tenant } from './api.models';
import { TenantSelectionService } from './tenant-selection.service';

type Section = 'overview' | 'contacts' | 'inbox' | 'onboarding';

@Component({
  selector: 'crm-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html'
})
export class AppComponent implements OnInit {
  readonly today = new Date();
  private readonly adminApi = inject(AdminApiService);
  private readonly tenantApi = inject(TenantApiService);
  readonly tenantSelection = inject(TenantSelectionService);
  readonly tenants = signal<Tenant[]>([]);
  readonly contacts = signal<Contact[]>([]);
  readonly inbox = signal<Inbox | null>(null);
  readonly health = signal<PhoneHealth | null>(null);
  readonly section = signal<Section>('overview');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly created = signal<CreatedTenant | null>(null);
  readonly search = signal('');
  readonly selectedTenant = computed(() => this.tenants().find(t => t.tenantId === this.tenantSelection.selectedTenantId()) ?? null);

  onboarding: CreateTenantRequest = { wabaId: '', phoneNumberId: '', permanentAccessToken: '', webhookVerifyToken: '', graphApiVersion: '25.0' };
  newContact = { phone: '', source: 'manual-import' };
  replyDraft: Record<string, string | undefined> = {};

  ngOnInit(): void { this.loadTenants(); }

  loadTenants(selectId?: string): void {
    this.adminApi.listTenants().subscribe({
      next: rows => {
        this.tenants.set(rows);
        const preferred = selectId ?? this.tenantSelection.selectedTenantId();
        this.tenantSelection.select(rows.some(t => t.tenantId === preferred) ? preferred : rows[0]?.tenantId ?? null);
        this.loadWorkspace();
      },
      error: error => this.showError(error)
    });
  }

  selectTenant(id: string): void {
    this.tenantSelection.select(id || null);
    this.error.set('');
    this.loadWorkspace();
  }

  go(section: Section): void {
    this.section.set(section);
    this.error.set('');
    if (section === 'contacts') this.loadContacts();
    if (section === 'inbox') this.loadInbox();
  }

  loadWorkspace(): void {
    if (!this.tenantSelection.selectedTenantId()) { this.contacts.set([]); this.inbox.set(null); this.health.set(null); return; }
    this.loading.set(true);
    this.tenantApi.getHealth().subscribe({ next: result => this.health.set(result), error: error => this.showError(error) });
    this.loadContacts();
    this.loadInbox(false);
    this.loading.set(false);
  }

  loadContacts(): void {
    if (!this.tenantSelection.selectedTenantId()) return;
    this.tenantApi.listContacts(this.search()).subscribe({ next: rows => this.contacts.set(rows), error: error => this.showError(error) });
  }

  onSearch(value: string): void { this.search.set(value); this.loadContacts(); }

  focusContact(): void { document.getElementById('contact-phone')?.focus(); }

  createTenant(): void {
    this.saving.set(true); this.error.set(''); this.notice.set(''); this.created.set(null);
    this.adminApi.createTenant({ ...this.onboarding }).subscribe({
      next: result => {
        this.saving.set(false); this.created.set(result); this.notice.set('Workspace connected. Copy the one-time webhook token if it was generated.');
        this.onboarding = { wabaId: '', phoneNumberId: '', permanentAccessToken: '', webhookVerifyToken: '', graphApiVersion: '25.0' };
        this.loadTenants(result.tenantId);
      },
      error: error => { this.saving.set(false); this.showError(error); }
    });
  }

  addContact(): void {
    if (!this.newContact.phone.trim()) return;
    this.saving.set(true); this.error.set('');
    this.tenantApi.optIn({ phone: this.newContact.phone.trim(), source: this.newContact.source, timestamp: new Date().toISOString() }).subscribe({
      next: () => { this.saving.set(false); this.newContact = { phone: '', source: 'manual-import' }; this.notice.set('Contact added with recorded opt-in.'); this.loadContacts(); },
      error: error => { this.saving.set(false); this.showError(error); }
    });
  }

  loadInbox(showLoading = true): void {
    if (!this.tenantSelection.selectedTenantId()) return;
    if (showLoading) this.loading.set(true);
    this.tenantApi.getInbox().subscribe({ next: result => { this.inbox.set(result); this.loading.set(false); }, error: error => { this.loading.set(false); this.showError(error); } });
  }

  sendReply(contactId: string): void {
    const message = this.replyDraft[contactId]?.trim();
    if (!message) return;
    this.saving.set(true); this.error.set('');
    this.tenantApi.reply(contactId, message).subscribe({
      next: result => { this.saving.set(false); if (result.succeeded) { this.replyDraft[contactId] = ''; this.notice.set('Reply sent.'); this.loadInbox(false); } else this.error.set(result.errorMessage ?? 'The reply could not be sent.'); },
      error: error => { this.saving.set(false); this.showError(error); }
    });
  }

  private showError(error: unknown): void {
    const response = error as HttpErrorResponse;
    this.error.set(response?.error?.error ?? response?.error?.title ?? response?.message ?? 'Could not reach the API. Check that the backend is running.');
  }
}
