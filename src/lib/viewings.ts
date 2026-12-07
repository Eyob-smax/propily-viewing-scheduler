import type { PoolClient } from 'pg';
import { DEFAULT_AGENCY_TIMEZONE, utcToLocalParts } from './timezone';

export interface ViewingRow {
  id: string;
  agency_id: string;
  property_id: string;
  property_title: string;
  property_address: string;
  property_postcode: string;
  property_lat: number;
  property_lng: number;
  agent_id: string;
  agent_name: string | null;
  applicant_name: string;
  applicant_email: string;
  applicant_phone: string;
  starts_at: Date;
  ends_at: Date;
  status: 'pending' | 'confirmed' | 'cancelled';
  notes: string;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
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

export function serializeViewing(row: ViewingRow, zone = DEFAULT_AGENCY_TIMEZONE): ViewingDto {
  const startLocal = utcToLocalParts(row.starts_at, zone);
  const endLocal = utcToLocalParts(row.ends_at, zone);
  return {
    id: row.id,
    agencyId: row.agency_id,
    propertyId: row.property_id,
    propertyTitle: row.property_title,
    propertyAddress: row.property_address,
    propertyPostcode: row.property_postcode,
    propertyLat: row.property_lat,
    propertyLng: row.property_lng,
    agentId: row.agent_id,
    agentName: row.agent_name ?? 'Assigned Agent',
    applicantName: row.applicant_name,
    applicantEmail: row.applicant_email,
    applicantPhone: row.applicant_phone,
    startsAt: row.starts_at.toISOString(),
    endsAt: row.ends_at.toISOString(),
    localDate: startLocal.date,
    localStartTime: startLocal.time,
    localEndTime: endLocal.time,
    offsetName: startLocal.offsetName,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export const VIEWING_SELECT_SQL = `
  SELECT
    v.id,
    v.agency_id,
    v.property_id,
    p.title AS property_title,
    p.address AS property_address,
    p.postcode AS property_postcode,
    p.lat AS property_lat,
    p.lng AS property_lng,
    v.agent_id,
    get_agent_display_name(v.agent_id) AS agent_name,
    v.applicant_name,
    v.applicant_email,
    v.applicant_phone,
    v.starts_at,
    v.ends_at,
    v.status,
    v.notes,
    v.created_by,
    v.created_at,
    v.updated_at
  FROM viewings v
  JOIN properties p ON p.id = v.property_id
`;

export async function fetchViewingById(
  client: PoolClient,
  viewingId: string,
  zone = DEFAULT_AGENCY_TIMEZONE,
): Promise<ViewingDto | null> {
  const res = await client.query<ViewingRow>(`${VIEWING_SELECT_SQL} WHERE v.id = $1 LIMIT 1`, [
    viewingId,
  ]);
  const row = res.rows[0];
  return row ? serializeViewing(row, zone) : null;
}
