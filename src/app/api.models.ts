export interface Tenant {
  tenantId: string;
  wabaId: string;
  phoneNumberId: string;
  messagingTier: string;
  phoneNumberQualityRating: string;
  phoneNumberStatusLastSyncedAt: string | null;
}

export interface CreateTenantRequest {
  wabaId: string;
  phoneNumberId: string;
  permanentAccessToken: string;
  webhookVerifyToken?: string;
  graphApiVersion?: string;
}

export interface CreatedTenant {
  tenantId: string;
  wabaId: string;
  phoneNumberId: string;
  accessTokenReference: string;
  wabaIdSecretName: string;
  phoneNumberIdSecretName: string;
  permanentAccessTokenSecretName: string;
  webhookVerifyTokenSecretName: string;
  graphApiVersionSecretName: string;
  graphApiVersion: string;
  webhookVerifyTokenGenerated: boolean;
  generatedWebhookVerifyToken: string | null;
}

export interface Contact {
  contactId: string;
  phone: string;
  optInStatus: string;
  optInTimestamp: string | null;
  optOutTimestamp: string | null;
  source: string | null;
  optOutSource: string | null;
  tags: string[];
  lastInboundAt: string | null;
}

export interface OptInRequest { phone: string; timestamp: string; source: string; }
export interface ConsentResult { tenantId: string; contactId: string; phone: string; optInStatus: string; optInTimestamp: string | null; source: string | null; }

export interface Inbox {
  tenantId: string;
  generatedAt: string;
  windowStartsAt: string;
  activeContactCount: number;
  contacts: InboxContact[];
}
export interface InboxContact { contactId: string; phone: string; lastInboundAt: string; windowExpiresAt: string; messages: InboxMessage[]; }
export interface InboxMessage { id: string; metaMessageId: string; fromPhone: string; type: string; textBody: string | null; receivedAt: string; direction: 'inbound' | 'outbound'; }
export interface ReplyResult { succeeded: boolean; messageId: string | null; errorCode: string | null; errorMessage: string | null; }

export interface PhoneHealth {
  tenantId: string;
  phoneNumberId: string;
  qualityRating: string;
  messagingTier: string;
  messagingTierCapacity: number | null;
  isMessagingTierUnlimited: boolean;
  lastSyncedAt: string | null;
  isStale: boolean;
  lastSyncError: string | null;
  warning: string | null;
}

export interface WhatsAppTemplate { id: string; name: string; language: string; category: string; status: string; componentsJson: string; }
export interface Campaign { id: string; status: string; templateName: string; targetRecipientCount: number; sentCount: number; failedCount: number; startedAt: string | null; completedAt: string | null; failureReason: string | null; }
export interface CampaignCreated { campaignId: string; status: string; templateName: string; }
export interface CampaignLaunch { campaignId: string; jobId: string; status: string; }
export interface CampaignPreview { recipientCount: number; recipientLimit: number | null; withinLimit: boolean; }
export interface AutoReplySettings { enabled: boolean; welcomeReplyText: string; quoteKeyword: string; quoteReplyText: string; }
