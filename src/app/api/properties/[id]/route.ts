import { requireSession } from '@/lib/auth';
import { withRls } from '@/lib/db';
import { isValidUuid, jsonError, jsonOk } from '@/lib/http';

interface PropertyRow {
  id: string;
  agency_id: string;
  landlord_id: string;
  title: string;
  address: string;
  postcode: string;
  lat: number;
  lng: number;
  bedrooms: number;
  rent_pcm: number;
  created_at: Date;
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireSession(request);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return jsonError(404, 'NOT_FOUND', 'Property not found.');
  }

  const property = await withRls(auth.session, async (client) => {
    const res = await client.query<PropertyRow>(
      `SELECT id, agency_id, landlord_id, title, address, postcode, lat, lng, bedrooms, rent_pcm, created_at
       FROM properties
       WHERE id = $1
       LIMIT 1`,
      [id],
    );
    return res.rows[0] ?? null;
  });

  if (!property) {
    return jsonError(404, 'NOT_FOUND', 'Property not found.');
  }

  return jsonOk({
    property: {
      id: property.id,
      agencyId: property.agency_id,
      landlordId: property.landlord_id,
      title: property.title,
      address: property.address,
      postcode: property.postcode,
      lat: property.lat,
      lng: property.lng,
      bedrooms: property.bedrooms,
      rentPcm: property.rent_pcm,
      createdAt: property.created_at.toISOString(),
    },
  });
}
