import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AutoReplySettings, Campaign, CampaignCreated, CampaignLaunch, CampaignPreview, ConsentResult, Contact, CreateTenantRequest, CreatedTenant, Inbox, PhoneHealth, ReplyResult, Tenant, OptInRequest, WhatsAppTemplate } from './api.models';
import { TenantSelectionService } from './tenant-selection.service';
import { environment } from '../environments/environment';

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private readonly http = inject(HttpClient);
  listTenants(): Observable<Tenant[]> { return this.http.get<Tenant[]>(`${environment.apiBaseUrl}/api/admin/tenants`); }
  createTenant(request: CreateTenantRequest): Observable<CreatedTenant> { return this.http.post<CreatedTenant>(`${environment.apiBaseUrl}/api/admin/tenants`, request); }
}

@Injectable({ providedIn: 'root' })
export class TenantApiService {
  private readonly http = inject(HttpClient);
  private readonly selection = inject(TenantSelectionService);

  private get tenantId(): string {
    const id = this.selection.selectedTenantId();
    if (!id) throw new Error('Select a tenant before loading CRM data.');
    return id;
  }
  private get headers(): HttpHeaders { return new HttpHeaders({ 'X-Tenant-Id': this.tenantId }); }
  private get base(): string { return `${environment.apiBaseUrl}/api/tenants/${this.tenantId}`; }

  listContacts(search = ''): Observable<Contact[]> {
    const params = search ? new HttpParams().set('search', search) : new HttpParams();
    return this.http.get<Contact[]>(`${this.base}/contacts`, { headers: this.headers, params });
  }
  optIn(request: OptInRequest): Observable<ConsentResult> { return this.http.post<ConsentResult>(`${this.base}/contacts/opt-in`, request, { headers: this.headers }); }
  getInbox(): Observable<Inbox> { return this.http.get<Inbox>(`${this.base}/inbox`, { headers: this.headers }); }
  reply(contactId: string, message: string): Observable<ReplyResult> { return this.http.post<ReplyResult>(`${this.base}/inbox/${contactId}/reply`, { message }, { headers: this.headers }); }
  getHealth(): Observable<PhoneHealth> { return this.http.get<PhoneHealth>(`${this.base}/whatsapp/phone-number/status`, { headers: this.headers }); }
  getTemplates(): Observable<WhatsAppTemplate[]> { return this.http.get<WhatsAppTemplate[]>(`${this.base}/campaigns/templates`, { headers: this.headers }); }
  listCampaigns(): Observable<Campaign[]> { return this.http.get<Campaign[]>(`${this.base}/campaigns`, { headers: this.headers }); }
  previewCampaign(source = ''): Observable<CampaignPreview> { const params = source ? new HttpParams().set('source', source) : new HttpParams(); return this.http.get<CampaignPreview>(`${this.base}/campaigns/preview`, { headers: this.headers, params }); }
  createCampaign(templateId: string, segmentFilterJson: string | null, templateComponentsJson: string): Observable<CampaignCreated> { return this.http.post<CampaignCreated>(`${this.base}/campaigns`, { templateId, segmentFilterJson, templateComponentsJson }, { headers: this.headers }); }
  launchCampaign(id: string): Observable<CampaignLaunch> { return this.http.post<CampaignLaunch>(`${this.base}/campaigns/${id}/launch`, {}, { headers: this.headers }); }
  getAutoReply(): Observable<AutoReplySettings> { return this.http.get<AutoReplySettings>(`${this.base}/auto-reply`, { headers: this.headers }); }
  saveAutoReply(settings: AutoReplySettings): Observable<AutoReplySettings> { return this.http.put<AutoReplySettings>(`${this.base}/auto-reply`, settings, { headers: this.headers }); }
}
