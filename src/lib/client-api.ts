export type UserRole = 'agency_admin' | 'agent' | 'landlord';

export interface SessionUser {
  userId: string;
  agencyId: string;
  agencyName: string;
  agencySlug: string;
  agencyTimezone: string;
  role: UserRole;
  fullName: string;
  email: string;
}

export interface DemoAccount {
  email: string;
  fullName: string;
  role: UserRole;
  agencyName: string;
  agencySlug: string;
}

export interface AgentDto {
  id: string;
  fullName: string;
  email: string;
  workStartTime: string;
  workEndTime: string;
  workDays: number[];
}

export interface PropertyDto {
  id: string;
  agencyId: string;
  landlordId: string;
  title: string;
  address: string;
  postcode: string;
  lat: number;
  lng: number;
  bedrooms: number;
  rentPcm: number;
  createdAt: string;
}

export interface ViewingDto {
  id: string;
  agencyId: string;
  propertyId: string;
  propertyTitle: string;
  propertyAddress: string;
  propertyPostcode: string;
  propertyLat: number;
  propertyLng: number;
  agentId: string;
  agentName: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  startsAt: string;
  endsAt: string;
  localDate: string;
  localStartTime: string;
  localEndTime: string;
  offsetName: string;
  status: 'pending' | 'confirmed' | 'cancelled';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface RouteStopSummary {
  propertyId: string;
  propertyTitle: string;
  lat: number;
  lng: number;
  startsAt: string;
  endsAt: string;
}

export interface SmartSuggestionDto {
  agentId: string;
  agentName: string;
  startsAt: string;
  endsAt: string;
  localDate: string;
  localStartTime: string;
  localEndTime: string;
  offsetName: string;
  score: number;
  travelBeforeMinutes: number;
  travelAfterMinutes: number;
  distanceBeforeKm: number | null;
  distanceAfterKm: number | null;
  prevStop: RouteStopSummary | null;
  targetStop: RouteStopSummary;
  nextStop: RouteStopSummary | null;
  reason: string;
}

export interface AuditLogDto {
  id: string;
  agencyId: string;
  viewingId: string | null;
  actorType: 'user' | 'applicant' | 'system';
  actorUserId: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  createdAt: string;
}

export interface MagicViewingDto {
  viewingId: string;
  agencyName: string;
  agencyTimezone: string;
  propertyTitle: string;
  propertyAddress: string;
  propertyPostcode: string;
  propertyLat: number;
  propertyLng: number;
  agentFirstName: string;
  applicantName: string;
  startsAt: string;
  endsAt: string;
  localDate: string;
  localStartTime: string;
  localEndTime: string;
  offsetName: string;
  status: 'pending' | 'confirmed' | 'cancelled';
  expiresAt: string;
}

export interface MagicSlotDto {
  startsAt: string;
  endsAt: string;
  localStartTime: string;
  localEndTime: string;
  offsetName: string;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

export async function apiFetch<T>(input: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }

  const response = await fetch(input, {
    ...init,
    headers,
    credentials: 'same-origin',
  });

  if (!response.ok) {
    let code = 'REQUEST_FAILED';
    let message = `Request failed (${response.status})`;
    try {
      const parsed = (await response.json()) as ApiErrorPayload;
      if (parsed.error?.code) code = parsed.error.code;
      if (parsed.error?.message) message = parsed.error.message;
    } catch {
      // Response body was not JSON
    }
    throw new ApiClientError(response.status, code, message);
  }

  return (await response.json()) as T;
}
