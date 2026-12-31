/// <reference types="vite/client" />

export const CITY_CENTER = {
  lat: Number(import.meta.env.VITE_CITY_LAT || 28.4780),
  lon: Number(import.meta.env.VITE_CITY_LON || 77.5175)
};

// 850 m GIS radius maps to ~24 scene units (48-unit city footprint).
export const GEO_SCALE = 0.028;
export const MAP_RADIUS_METERS = 850;
