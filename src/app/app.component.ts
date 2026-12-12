import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApiService, TenantApiService } from './api.services';
import { AutoReplySettings, Campaign, CampaignPreview, Contact, Inbox, PhoneHealth, Tenant, WhatsAppTemplate } from './api.models';
import { TenantSelectionService } from './tenant-selection.service';
import { AuthService } from './auth.service';

type Section = 'overview' | 'contacts' | 'inbox' | 'campaigns' | 'automation';

@Component({
  selector: 'crm-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html'
})
export class AppComponent implements OnInit, OnDestroy {
  readonly today = new Date();
  readonly currentTime = signal(new Date());
  readonly greeting = computed(() => {
    const hour = this.currentTime().getHours();
    return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  });
  private readonly adminApi = inject(AdminApiService);
  readonly auth = inject(AuthService);
  private readonly tenantApi = inject(TenantApiService);
  readonly tenantSelection = inject(TenantSelectionService);
  readonly tenants = signal<Tenant[]>([]);
  readonly contacts = signal<Contact[]>([]);
  readonly inbox = signal<Inbox | null>(null);
  readonly selectedContactId = signal<string | null>(null);
  readonly health = signal<PhoneHealth | null>(null);
  readonly section = signal<Section>('overview');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly templates = signal<WhatsAppTemplate[]>([]);
  readonly campaigns = signal<Campaign[]>([]);
  readonly campaignPreview = signal<CampaignPreview | null>(null);
  readonly draftCampaignId = signal('');
  readonly autoReply = signal<AutoReplySettings>({ enabled: false, welcomeReplyText: '', quoteKeyword: 'QUOTE', quoteReplyText: '' });
  readonly selectedTemplate = signal('');
  readonly segmentSource = signal('');
  readonly templateComponentsJson = signal('[]');
  readonly search = signal('');
  readonly selectedTenant = computed(() => this.tenants().find(t => t.tenantId === this.tenantSelection.selectedTenantId()) ?? null);

  newContact = { phone: '', source: 'manual-import' };
  replyDraft: Record<string, string | undefined> = {};
  loginEmail = 'info@successful.ind.in';
  loginPassword = '';
  currentPassword = '';
  newPassword = '';
  authBusy = false;
  authError = '';
  private inboxRefreshHandle: ReturnType<typeof setInterval> | null = null;
  private campaignRefreshHandle: ReturnType<typeof setInterval> | null = null;
  private greetingRefreshHandle: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.greetingRefreshHandle = setInterval(() => this.currentTime.set(new Date()), 60_000);
    if (this.auth.authenticated() && !this.auth.mustChangePassword()) this.loadTenants();
  }
  ngOnDestroy(): void {
    this.stopCampaignPolling();
    this.stopInboxPolling();
    if (this.greetingRefreshHandle !== null) clearInterval(this.greetingRefreshHandle);
  }

  login(): void {
    this.authBusy = true; this.authError = '';
    this.auth.login(this.loginEmail, this.loginPassword).subscribe({
      next: result => { this.authBusy = false; this.loginPassword = ''; if (!result.mustChangePassword) this.loadTenants(); },
      error: error => { this.authBusy = false; this.authError = error?.error?.error ?? 'Sign-in failed. Check your credentials and try again.'; }
    });
  }

  changePassword(): void {
    this.authBusy = true; this.authError = '';
    this.auth.changePassword(this.currentPassword, this.newPassword).subscribe({
      next: () => {
        const password = this.newPassword;
        this.currentPassword = ''; this.newPassword = '';
        this.auth.login(this.loginEmail, password).subscribe({
          next: () => { this.authBusy = false; this.loadTenants(); },
          error: () => { this.authBusy = false; this.auth.clear(); this.authError = 'Password changed. Sign in again with your new password.'; }
        });
      },
      error: error => { this.authBusy = false; this.authError = error?.error?.error ?? 'Could not change password.'; }
    });
  }

  logout(): void { this.stopInboxPolling(); this.stopCampaignPolling(); this.auth.clear(); this.tenants.set([]); this.inbox.set(null); this.contacts.set([]); }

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
    if (section === 'inbox') this.startInboxPolling(); else this.stopInboxPolling();
    if (section === 'campaigns') this.startCampaignPolling(); else this.stopCampaignPolling();
    if (section === 'contacts') this.loadContacts();
    if (section === 'inbox') this.loadInbox();
    if (section === 'campaigns') { this.loadTemplates(); this.loadCampaigns(); }
    if (section === 'automation') this.loadAutoReply();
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
    this.tenantApi.getInbox().subscribe({
      next: result => {
        this.inbox.set(result);
        const selectedId = this.selectedContactId();
        if (!selectedId || !result.contacts.some(contact => contact.contactId === selectedId)) {
          this.selectedContactId.set(result.contacts[0]?.contactId ?? null);
        }
        this.loading.set(false);
      },
      error: error => { this.loading.set(false); this.showError(error); }
    });
  }

  selectConversation(contactId: string): void { this.selectedContactId.set(contactId); }

  private startInboxPolling(): void {
    this.stopInboxPolling();
    this.inboxRefreshHandle = setInterval(() => {
      if (this.section() === 'inbox' && this.auth.authenticated() && !this.auth.mustChangePassword()) {
        this.loadInbox(false);
      }
    }, 10_000);
  }

  private stopInboxPolling(): void {
    if (this.inboxRefreshHandle !== null) {
      clearInterval(this.inboxRefreshHandle);
      this.inboxRefreshHandle = null;
    }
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

  loadTemplates(): void {
    this.tenantApi.getTemplates().subscribe({
      next: rows => { this.templates.set(rows); if (!rows.some(t => t.id === this.selectedTemplate() && t.status === 'APPROVED' && t.category === 'MARKETING')) this.onTemplateChange(rows.find(t => t.status === 'APPROVED' && t.category === 'MARKETING')?.id ?? ''); },
      error: error => this.showError(error)
    });
  }

  loadCampaigns(): void { this.tenantApi.listCampaigns().subscribe({ next: rows => this.campaigns.set(rows), error: error => this.showError(error) }); }
  campaignProgress(campaign: Campaign): number {
    if (campaign.status === 'Completed') return 100;
    if (campaign.targetRecipientCount <= 0) return 0;
    return Math.min(100, Math.round(((campaign.sentCount + campaign.failedCount) / campaign.targetRecipientCount) * 100));
  }

  private startCampaignPolling(): void {
    this.stopCampaignPolling();
    this.campaignRefreshHandle = setInterval(() => {
      if (this.section() === 'campaigns' && this.auth.authenticated() && !this.auth.mustChangePassword()) this.loadCampaigns();
    }, 5000);
  }

  private stopCampaignPolling(): void {
    if (this.campaignRefreshHandle !== null) {
      clearInterval(this.campaignRefreshHandle);
      this.campaignRefreshHandle = null;
    }
  }

  onTemplateChange(id: string): void { this.selectedTemplate.set(id); this.draftCampaignId.set(''); }
  onSegmentSourceChange(source: string): void { this.segmentSource.set(source); this.campaignPreview.set(null); this.draftCampaignId.set(''); }
  onComponentsChange(value: string): void { this.templateComponentsJson.set(value); this.draftCampaignId.set(''); }

  previewRecipients(): void {
    this.saving.set(true); this.error.set('');
    this.tenantApi.previewCampaign(this.segmentSource()).subscribe({
      next: result => { this.saving.set(false); this.campaignPreview.set(result); this.draftCampaignId.set(''); },
      error: error => { this.saving.set(false); this.showError(error); }
    });
  }

  createCampaignDraft(): void {
    if (!this.selectedTemplate()) return;
    if (!this.campaignPreview() || !this.campaignPreview()!.withinLimit) { this.error.set('Preview recipients and confirm the audience is within your messaging limit first.'); return; }
    const source = this.segmentSource().trim();
    let segment: string | null = null;
    if (source) segment = JSON.stringify({ source });
    this.saving.set(true); this.error.set(''); this.notice.set('');
    this.tenantApi.createCampaign(this.selectedTemplate(), segment, this.templateComponentsJson()).subscribe({
      next: draft => { this.saving.set(false); this.draftCampaignId.set(draft.campaignId); this.notice.set('Draft saved. Review the recipient count, then launch when ready.'); this.loadCampaigns(); },
      error: error => { this.saving.set(false); this.showError(error); }
    });
  }

  launchDraft(): void {
    const id = this.draftCampaignId();
    if (!id || !this.campaignPreview()?.withinLimit || !window.confirm(`Launch this broadcast to ${this.campaignPreview()?.recipientCount ?? 0} opted-in contacts?`)) return;
    this.saving.set(true); this.error.set('');
    this.tenantApi.launchCampaign(id).subscribe({
      next: () => { this.saving.set(false); this.draftCampaignId.set(''); this.notice.set('Broadcast queued. Delivery status will update as Meta responds.'); this.loadCampaigns(); },
      error: error => { this.saving.set(false); this.showError(error); this.loadCampaigns(); }
    });
  }

  loadAutoReply(): void { this.tenantApi.getAutoReply().subscribe({ next: value => this.autoReply.set(value), error: error => this.showError(error) }); }

  updateAutoReply<K extends keyof AutoReplySettings>(key: K, value: AutoReplySettings[K]): void {
    this.autoReply.update(current => ({ ...current, [key]: value }));
  }

  saveAutoReply(): void {
    this.saving.set(true); this.error.set('');
    this.tenantApi.saveAutoReply(this.autoReply()).subscribe({
      next: value => { this.saving.set(false); this.autoReply.set(value); this.notice.set('Automatic replies saved.'); },
      error: error => { this.saving.set(false); this.showError(error); }
    });
  }

  private showError(error: unknown): void {
    const response = error as HttpErrorResponse;
    this.error.set(response?.error?.error ?? response?.error?.title ?? response?.message ?? 'Could not reach the API. Check that the backend is running.');
  }
}
