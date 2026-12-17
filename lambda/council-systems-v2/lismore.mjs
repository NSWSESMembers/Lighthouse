/**
 * Lismore City Council flood monitoring cameras
 * (https://www.lismore.nsw.gov.au/Community/Natural-hazards-and-emergency-information/Flood-information-for-Lismore1/Flood-monitoring-cameras).
 *
 * The council's page shows each camera's image from its own server,
 * https://ldn.lismore.nsw.gov.au/FMC/LSM{n}_latest.jpg, a fixed URL that
 * always serves the latest image (1024x576, about 150 KB). Its Last-Modified
 * is when it was uploaded, a few minutes after the time stamped on the image,
 * read with a HEAD request. Twice a day in dry conditions, every 15 minutes
 * once rising water is detected.
 *
 * Positions are from the council page's Google Maps link for each camera.
 * Which way each looks: worked out by us from the road (OpenStreetMap), aerial
 * imagery (NSW Spatial Services) and its image, including the shadows at the
 * time stamped on it.
 *
 * The Bruxner Highway at Ballina Road camera the page mentions is a Live
 * Traffic camera, not the council's, so it isn't here.
 */

import { cameraDataset } from './cameras.mjs';
import { lastModifiedTime } from './coffsharbour.mjs';

const FMC = 'https://ldn.lismore.nsw.gov.au/FMC';

// id is ours (routes are lower case); n is the camera's number on the
// council's server. `more` is the camera's view, { bearing, fov } (cameras.mjs).
const camera = (id, n, name, lat, lng, more = {}) => {
  const imageUrl = `${FMC}/LSM${n}_latest.jpg`;
  return {
    id, name, lat, lng, ...more,
    latest: async ({ fetchHead }) => {
      const res = await fetchHead(imageUrl);
      return { imageUrl, takenAt: lastModifiedTime(res.headers.get('last-modified')) };
    },
  };
};

const CAMERAS = [
  camera('wyrallahroad', 1, 'Wyrallah Road, Monaltrie (Gundurimba Creek)', -28.845529, 153.289177, { bearing: 198 }),
  camera('boatharbourroad', 2, 'Boatharbour Road, Boat Harbour (Wilsons River)', -28.780568, 153.357689, { bearing: 210 }),
  camera('nimbinroad', 3, 'Nimbin Road, Coffee Camp (Goolmangar Creek)', -28.643355, 153.219821, { bearing: 320 }),
];

export const lismore = {
  name: 'Lismore City Council',
  system: 'Flood monitoring cameras',
  datasets: {
    'flood-cameras': cameraDataset('lismore', CAMERAS),
  },
};
