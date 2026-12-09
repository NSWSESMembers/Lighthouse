/**
 * The Headquarters/Search result that a search term was meant to find.
 *
 * Beacon matches the term anywhere in a unit's code or name, so a search for
 * one unit can return several (a code is often the start of another unit's
 * name) and the wanted one is not always first. An exact code match wins,
 * then an exact name match, then the first result.
 */
export function pickHeadquarters(results, search) {
  if (!results?.length) return null;
  const term = String(search || '').trim().toUpperCase();
  const same = (value) => String(value || '').trim().toUpperCase() === term;
  return (
    results.find((r) => same(r.Entity?.Code)) ||
    results.find((r) => same(r.Entity?.Name)) ||
    results[0]
  );
}
