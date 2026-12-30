/// <reference types="vite/client" />

export const CITY_CENTER = {
  lat: Number(import.meta.env.VITE_CITY_LAT || 28.6139),
  lon: Number(import.meta.env.VITE_CITY_LON || 77.2090)
};

export const GEO_SCALE = 0.018;
export const MAP_RADIUS_METERS = 850;
