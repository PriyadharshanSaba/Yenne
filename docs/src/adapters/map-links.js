// Google Maps links. They open the app where it is installed.
export const searchFor = text => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}`;
export const directionsTo = ({ lat, lon }) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
/** For a store known only by locality: let the map find it. */
export const searchForStore = store => searchFor([store.name, store.address || store.area, store.city].filter(Boolean).join(", "));
