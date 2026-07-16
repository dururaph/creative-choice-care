// GPS distance helper for EVV-style (Electronic Visit Verification)
// visit check-in: compares the caregiver's device location against the
// client's registered home coordinates using the Haversine formula.
//
// This is the DATA foundation for EVV compliance (location + timestamp,
// verified at both visit start and end). It is not, by itself, a
// certified EVV submission -- most state Medicaid programs require this
// data to flow through a state-mandated aggregator (e.g. Sandata,
// HHAeXchange), which is a separate business/enrollment process with the
// state, not something added in code.

const EARTH_RADIUS_FT = 20925646.3; // Earth's radius in feet

// Default allowed distance between a caregiver's device and the client's
// home before a clock-in is flagged as outside the geofence.
export const GEOFENCE_RADIUS_FT = 100;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

// Great-circle distance between two lat/lng points, in feet.
export function distanceFt(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_FT * c;
}

// Wraps the browser Geolocation API in a promise. Rejects with a
// human-readable message on denial/timeout/unsupported browsers, since
// caregivers in the field need a clear reason if a clock-in fails.
export function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('This device/browser does not support location services.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Location permission was denied. Enable location access for this site to clock in/out.'));
        } else {
          reject(new Error('Could not get your location: ' + err.message));
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}

// Checks a device position against a client's home coordinates. Returns
// null (meaning "skip verification") if the client has no coordinates on
// file yet, so this never blocks a visit for a client the admin hasn't
// geocoded -- it just won't be GPS-verified.
export function checkGeofence(deviceLat, deviceLng, homeLat, homeLng, radiusFt = GEOFENCE_RADIUS_FT) {
  if (homeLat == null || homeLng == null) return null;
  const distance = distanceFt(deviceLat, deviceLng, homeLat, homeLng);
  return { distanceFt: distance, withinRange: distance <= radiusFt };
}
