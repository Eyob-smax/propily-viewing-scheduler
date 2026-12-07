export interface GeoPoint {
  lat: number;
  lng: number;
  propertyId?: string;
}

const EARTH_RADIUS_KM = 6371.0088;
const URBAN_ROAD_FACTOR = 1.3;
const MINUTES_PER_KM = 3.0; // ~20 km/h urban London average
const PARKING_BUFFER_MINUTES = 5;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const dLat = lat2 - lat1;
  const dLng = toRadians(b.lng - a.lng);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function estimateTravelMinutes(a: GeoPoint, b: GeoPoint): number {
  if (a.propertyId && b.propertyId && a.propertyId === b.propertyId) {
    return 0;
  }
  const straightKm = haversineKm(a, b);
  if (straightKm < 0.02) {
    return 0;
  }
  const rawMinutes = straightKm * URBAN_ROAD_FACTOR * MINUTES_PER_KM + PARKING_BUFFER_MINUTES;
  return Math.max(10, Math.ceil(rawMinutes / 5) * 5);
}
