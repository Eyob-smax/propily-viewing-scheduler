import type { NextResponse } from 'next/server';
import { getPgErrorMessage, isPgErrorCode } from './db';
import { jsonError } from './http';
import { utcToLocalParts } from './timezone';

export interface MagicInspectRow {
  viewing_id: string;
  agency_name: string;
  agency_timezone: string;
  property_title: string;
  property_address: string;
  property_postcode: string;
  property_lat: number;
  property_lng: number;
  agent_first_name: string;
  agent_work_start: string;
  agent_work_end: string;
  agent_work_days: number[];
  applicant_name: string;
  starts_at: Date;
  ends_at: Date;
  status: 'pending' | 'confirmed' | 'cancelled';
  expires_at: Date;
}

export function serializeMagicInspection(row: MagicInspectRow) {
  const zone = row.agency_timezone || 'Europe/London';
  const startLocal = utcToLocalParts(row.starts_at, zone);
  const endLocal = utcToLocalParts(row.ends_at, zone);

  return {
    viewingId: row.viewing_id,
    agencyName: row.agency_name,
    agencyTimezone: zone,
    propertyTitle: row.property_title,
    propertyAddress: row.property_address,
    propertyPostcode: row.property_postcode,
    propertyLat: row.property_lat,
    propertyLng: row.property_lng,
    agentFirstName: row.agent_first_name,
    applicantName: row.applicant_name,
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at.toISOString(),
    localDate: startLocal.date,
    localStartTime: startLocal.time,
    localEndTime: endLocal.time,
    offsetName: startLocal.offsetName,
    status: row.status,
    expiresAt: row.expires_at.toISOString(),
  };
}

export function mapMagicLinkPgError(error: unknown): NextResponse | null {
  if (
    isPgErrorCode(error, '23P01') ||
    isPgErrorCode(error, '40P01') ||
    isPgErrorCode(error, '40001')
  ) {
    return jsonError(
      409,
      'SLOT_CONFLICT',
      'That slot was just booked by someone else. Please pick another available time.',
    );
  }

  const msg = getPgErrorMessage(error) ?? '';
  if (msg.includes('MAGIC_LINK_INVALID')) {
    return jsonError(
      404,
      'MAGIC_LINK_INVALID',
      'This viewing link is invalid. Please contact your estate agent for a fresh link.',
    );
  }
  if (msg.includes('MAGIC_LINK_REVOKED')) {
    return jsonError(
      410,
      'MAGIC_LINK_REVOKED',
      'This viewing link has been replaced by a newer link and is no longer active.',
    );
  }
  if (msg.includes('MAGIC_LINK_EXPIRED')) {
    return jsonError(
      410,
      'MAGIC_LINK_EXPIRED',
      'This viewing link has expired. Please contact your estate agent for a new link.',
    );
  }
  if (msg.includes('VIEWING_CANCELLED')) {
    return jsonError(
      409,
      'VIEWING_CANCELLED',
      'This viewing has already been cancelled and cannot be changed.',
    );
  }
  if (msg.includes('INVALID_SLOT_DURATION')) {
    return jsonError(400, 'INVALID_SLOT_DURATION', 'Viewings must be exactly 30 minutes.');
  }

  return null;
}
