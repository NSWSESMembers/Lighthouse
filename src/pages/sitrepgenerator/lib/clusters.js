/*
  Cluster headquarters. Beacon has no entity for a cluster, so they come from
  static/resources/unitClusters.json, which names each unit's cluster. Unit
  names there are "Name-Name" where Beacon has "Name - Name".
*/

/** @returns {{id: string, name: string, units: string[]}[]}  by name */
export function groupClusters(byUnit) {
  const clusters = new Map();
  Object.entries(byUnit || {}).forEach(([unit, { clusterCode, clusterName }]) => {
    if (!clusters.has(clusterCode)) clusters.set(clusterCode, { id: clusterCode, name: clusterName, units: [] });
    clusters.get(clusterCode).units.push(unit);
  });
  return [...clusters.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function searchClusters(clusters, query) {
  const wanted = query.trim().toLowerCase();
  return clusters.filter((c) => c.name.toLowerCase().includes(wanted) || c.id.toLowerCase() === wanted);
}

const key = (name) => String(name || '').replace(/\s*-\s*/g, '-').trim().toLowerCase();

/**
 * The Beacon headquarters of a cluster's units.
 *
 * @param {string[]} units  names as unitClusters.json has them
 * @param {(query: string) => Promise<object[]>} search  Beacon entities
 * @returns {Promise<{entities: object[], missing: string[]}>}
 */
export async function findUnits(units, search) {
  const results = await Promise.all(
    units.map(async (unit) => {
      // The part before any hyphen is in Beacon's name however it is spaced.
      const found = await search(unit.split('-')[0]);
      return found.find((e) => e.HeadquartersStatusTypeId != null && key(e.Name) === key(unit)) || null;
    }),
  );
  return {
    entities: results.filter(Boolean),
    missing: units.filter((_, i) => !results[i]),
  };
}
