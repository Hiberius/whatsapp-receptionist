// Typed API client for Client Components. On the server, call the services in
// `src/server` directly.

export {
  createBillingClient,
  type BillingClient,
  type BillingPlan,
  type BillingTenantStatus,
  type BillingStatus,
  type CheckoutPlan,
  type CheckoutSessionResult,
  type BillingPortalResult,
  BillingStatusSchema,
  CheckoutSessionResultSchema,
  BillingPortalResultSchema,
} from './billing';

export {
  createUsageClient,
  type UsageClient,
  type UsageSnapshot,
  type UsageMetricSnapshot,
  type UsagePlanKey,
  UsageSnapshotSchema,
} from './usage';

export {
  createConversationsClient,
  type ConversationsClient,
  type SendOperatorMessageInput,
  type SendOperatorMessageResult,
  SendOperatorMessageInputSchema,
  SendOperatorMessageResultSchema,
} from './conversations';

export { ApiError, isApiError, type ApiErrorCode } from './types';

export { apiFetch } from './fetch';
