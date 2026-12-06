/**
 * Byron Shire Council flood cameras around Mullumbimby
 * (https://www.byron.nsw.gov.au/Environment-Resilience/Emergency-Recovery/Floods/Flood-cameras).
 *
 * Envault cameras: the council's page shows each one's fixed Envault URL,
 * which always serves the latest image, so nothing is fetched to find it.
 * Envault sends no Last-Modified, so the time is only the one stamped on the
 * image. Every 15 minutes.
 *
 * Positions are from the camera layer of the council's Emergency Dashboard
 * (emergency.byron.nsw.gov.au, /dashboard/getCameras), except Mullumbimby
 * Road's, which the dashboard has 23 m back from the road in a paddock: its
 * image is from the road's edge, so we moved it 15 m towards the road. The
 * dashboard has no direction for them. Which way each looks: worked out by us
 * from the road (OpenStreetMap), aerial imagery (NSW Spatial Services) and its
 * image, including the shadows at the time stamped on it. Myocum Road's is a
 * very wide lens.
 */

import { cameraDataset } from './cameras.mjs';

const ENVAULT = (content) => `https://www.envault.com.au/api?contentUrl=${content}`;

// id is ours (routes are lower case); content is the camera's Envault id.
// `more` is the camera's view, { bearing, fov } (cameras.mjs).
const camera = (id, content, name, lat, lng, more = {}) => ({
  id, name, lat, lng, ...more,
  latest: async () => ({ imageUrl: ENVAULT(content), takenAt: null }),
});

const CAMERAS = [
  camera('mullumbimbyroad', '68f967401e5b5', "Mullumbimby Road, near Uncle Tom's", -28.57151, 153.52885, { bearing: 290 }),
  camera('leftbankroad', '66834a3ad9c96', 'Left Bank Road, Mullumbimby', -28.559432, 153.483777, { bearing: 298 }),
  camera('mainarmroad', '66834a58aed02', 'Main Arm Road', -28.52935, 153.455115, { bearing: 310 }),
  camera('myocumroad', '66834a4c3c45a', 'Myocum Road', -28.61344, 153.506415, { bearing: 145, fov: 100 }),
];

export const byron = {
  name: 'Byron Shire Council',
  system: 'Flood cameras',
  datasets: {
    'flood-cameras': cameraDataset('byron', CAMERAS),
  },
};
