import { requireSession } from '@/lib/auth';
import { withRls } from '@/lib/db';
import { jsonOk } from '@/lib/http';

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

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (auth.error) return auth.error;

  const properties = await withRls(auth.session, async (client) => {
    const res = await client.query<PropertyRow>(
      `SELECT id, agency_id, landlord_id, title, address, postcode, lat, lng, bedrooms, rent_pcm, created_at
       FROM properties
       ORDER BY title ASC`,
    );
    return res.rows;
  });

  return jsonOk({
    properties: properties.map((p) => ({
      id: p.id,
      agencyId: p.agency_id,
      landlordId: p.landlord_id,
      title: p.title,
      address: p.address,
      postcode: p.postcode,
      lat: p.lat,
      lng: p.lng,
      bedrooms: p.bedrooms,
      rentPcm: p.rent_pcm,
      createdAt: p.created_at.toISOString(),
    })),
  });
}
