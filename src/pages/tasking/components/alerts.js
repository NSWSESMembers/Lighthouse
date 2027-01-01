import L from 'leaflet';
import ko from 'knockout';
import { etaClockNow } from '../models/Tasking.js';
import { findUnmarkedArrivals, ONSITE_GEOFENCE_DEFAULT_METRES } from '../utils/onsiteGeofence.js';

const ruleState = new Map(); // key: rule.id -> { collapsed: boolean, open: boolean, lastCount: number }
// key: rule.id -> the rule from the latest render. Listeners look the rule up
// here by id rather than closing over it: an alert's header listeners live as
// long as the alert, and a captured rule's onClick holds that render's jobs
// array, so every incident loaded when the alert first showed was kept alive
// (never freed after the sweep dropped it).
const currentRules = new Map();
// key: an alert's <ul> -> the items HTML last written to it, so a render with
// the same items leaves the list alone.
const listHtml = new WeakMap();
const LEVEL_CLASSES = ['alerts--warning', 'alerts--danger', 'alerts--caution', 'alerts--info'];
const itemsHtml = (items) => items.map(it => `<li data-id="${it.id}">${it.label}</li>`).join('');

/**
 * SVG hazard icon used in the header
 */
function hazardSvg() {
  return `
  <svg class="alerts__icon" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M1,21h22L12,2L1,21z M13,18h-2v-2h2V18z M13,14h-2v-4h2V14z"/>
  </svg>`;
}

/**
 * Create the Leaflet control container.
 * Returns { control: L.Control, container: HTMLElement }
 */
function createLeafletControl(L) {
  const ctl = L.control({ position: 'topright' });
  ctl.onAdd = function () {
    const container = L.DomUtil.create('div', 'alerts-root');
    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.disableScrollPropagation(container);
    ctl._container = container; // store for later
    return container;
  };
  return ctl;
}

/**
 * Render a list of active rules into the container. - RAW html no KO here yet
 * Each rule: { id, level, title, items:[{id,label}], count, onClick?, prominent? }
 *
 * prominent (boolean, optional) — when true the alert box draws extra attention:
 *   • opaque (rather than translucent) background for the level colour
 *   • 2 px solid border instead of 1 px semi-transparent
 *   • repeating pulse-glow box-shadow animation
 *   • enlarged hazard icon with a continuous ping ring
 *   • count wrapped in a solid filled badge
 */
function renderRules(container, rules, opts = {}) {
  const allowCollapse = opts.allowCollapse !== false;
  const expandedWidth = '280px';
  const collapsedWidth = '30px';
  container.style.display = rules.length ? '' : 'none';

  // Build a set of active rule IDs so we can remove stale DOM elements
  const activeIds = new Set(rules.map(r => r.id));
  currentRules.clear();
  rules.forEach(r => currentRules.set(r.id, r));

  // Remove DOM elements for rules that are no longer active
  container.querySelectorAll('[data-rule-id]').forEach(el => {
    if (!activeIds.has(el.getAttribute('data-rule-id'))) {
      el.remove();
    }
  });

  for (const rule of rules) {
    // --- restore / initialise state for this rule ---
    let state = ruleState.get(rule.id);
    if (!state) {
      state = { collapsed: false, open: false, lastCount: rule.count };
    } else {
      state.lastCount = rule.count;
    }
    if (!allowCollapse) {
      state.collapsed = false;
      state.open = true;
    }
    ruleState.set(rule.id, state);

    // --- check if a DOM element already exists for this rule ---
    let div = container.querySelector(`[data-rule-id="${rule.id}"]`);

    if (div) {
      // --- IN-PLACE UPDATE: only patch what changed, preserve all user state ---
      // This runs on every incident change (each live push), so it writes
      // nothing that's already right: any write inside a map corner sets off
      // popupAutoPan's MutationObserver, which re-measures every corner
      // control and forces a layout.
      const levelClass = `alerts--${rule.level}`;
      if (!div.classList.contains(levelClass)) {
        div.classList.remove(...LEVEL_CLASSES);
        div.classList.add(levelClass);
      }

      // Re-sync persisted collapsed/open state so transitions do not leave stale classes.
      if (!allowCollapse) {
        state.collapsed = false;
        state.open = true;
        ruleState.set(rule.id, state);
      }

      // classList.toggle with a force argument only writes when it changes.
      const isCollapsed = !!state.collapsed && allowCollapse;
      const isOpen = !isCollapsed && !!state.open;
      div.classList.toggle('alerts--collapsed', isCollapsed);
      div.classList.toggle('alerts--open', isOpen);

      const body = div.querySelector('.alerts');
      const width = isCollapsed ? collapsedWidth : expandedWidth;
      if (body && body.style.width !== width) body.style.width = width;

      const btn = div.querySelector('.alerts__btn');
      if (btn && btn.getAttribute('aria-expanded') !== String(isOpen)) btn.setAttribute('aria-expanded', String(isOpen));

      const hideBtn = div.querySelector('.alerts__hide-btn');
      const display = allowCollapse ? '' : 'none';
      if (hideBtn && hideBtn.style.display !== display) hideBtn.style.display = display;

      const titleEl = div.querySelector('.alerts__title');
      if (titleEl && titleEl.textContent !== String(rule.title)) titleEl.textContent = rule.title;

      const countEl = div.querySelector('.alerts__count');
      if (countEl && countEl.textContent !== String(rule.count)) countEl.textContent = rule.count;
      // keep prominent class in sync
      div.classList.toggle('alerts--prominent', !!rule.prominent);

      const ul = div.querySelector('.alerts__list');
      const html = itemsHtml(rule.items);
      if (ul && listHtml.get(ul) !== html) {
        ul.innerHTML = html;
        listHtml.set(ul, html);
        // Re-attach item click handlers
        if (typeof rule.onClick === 'function') attachItemClicks(ul, rule.id);
      }
      continue; // skip full creation — DOM element (incl classes) stays as-is
    }

    // --- FIRST-TIME CREATION for this rule ---
    div = document.createElement('div');
    div.setAttribute('data-rule-id', rule.id);
    let width = expandedWidth;
    div.className = `leaflet-control alerts alerts--${rule.level}`;
    if (rule.prominent) {
      div.classList.add('alerts--prominent');
    }
    if (state.collapsed) {
      div.classList.add('alerts--collapsed');
      width = collapsedWidth;
    }
    if (!state.collapsed && state.open) {
      div.classList.add('alerts--open');
    }

    // .alerts__glow is the prominent alert's pulsing glow (tasking.css). Only
    // its opacity animates, which the GPU runs; animating the alert's own
    // box-shadow repainted it every frame while any New incident existed.
    div.innerHTML = `
      <span class="alerts__glow" aria-hidden="true"></span>
      <div class="alerts" style="width: ${width};">
        <div class="alerts__header">
          <button type="button" class="alerts__btn" aria-expanded="${!state.collapsed && !!state.open}">
            ${hazardSvg()}
            <span class="alerts__title">${rule.title}</span>
            <span class="alerts__count">${rule.count}</span>
          </button>
          <button type="button" class="alerts__hide-btn" aria-label="Hide alerts">&times;</button>
        </div>
        <div class="alerts__panel">
          <ul class="alerts__list small">${itemsHtml(rule.items)}</ul>
        </div>
      </div>
    `;

    if (!allowCollapse) {
      div.querySelector('.alerts__hide-btn').style.display = 'none';
    }
    attachHeaderClicks(div, rule.id, { allowCollapse, expandedWidth, collapsedWidth });

    // optional item click handler (e.g. fly to job)
    if (typeof rule.onClick === 'function') attachItemClicks(div, rule.id);

    listHtml.set(div.querySelector('.alerts__list'), itemsHtml(rule.items));
    container.appendChild(div);
  }
}




// Header buttons: toggle open (un-collapsing first) and hide down to the icon.
// Takes the rule's id, not the rule -- see currentRules.
function attachHeaderClicks(div, ruleId, { allowCollapse, expandedWidth, collapsedWidth }) {
  const btn = div.querySelector('.alerts__btn');
  const hideBtn = div.querySelector('.alerts__hide-btn');
  const stateFor = () => ruleState.get(ruleId) || { collapsed: false, open: false, lastCount: currentRules.get(ruleId)?.count };

  // main button: toggle open; if collapsed, un-collapse first
  btn.addEventListener('click', () => {
    const st = stateFor();

    if (st.collapsed) {
      st.collapsed = false;
      st.open = true;
      ruleState.set(ruleId, st);
      div.classList.remove('alerts--collapsed');
      div.querySelector('.alerts').style.width = expandedWidth;

    }

    const openNow = !div.classList.contains('alerts--open');
    div.classList.toggle('alerts--open', openNow);
    btn.setAttribute('aria-expanded', String(openNow));
    st.open = openNow;
    ruleState.set(ruleId, st);
  });

  // hide button: collapse down to icon
  if (allowCollapse) {
    hideBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const st = stateFor();
      st.collapsed = true;
      st.open = false;
      st.lastCount = currentRules.get(ruleId)?.count;
      ruleState.set(ruleId, st);

      div.classList.remove('alerts--open');
      btn.setAttribute('aria-expanded', 'false');

      div.querySelector('.alerts').animate(
        [{ width: expandedWidth }, { width: collapsedWidth }],
        { duration: 300, easing: 'ease-in-out' }
      ).onfinish = () => {
        div.querySelector('.alerts').style.width = collapsedWidth;
      };
      div.classList.add('alerts--collapsed');
    });
  }
}

// Item clicks run the current rule's onClick (e.g. fly to job).
function attachItemClicks(root, ruleId) {
  root.querySelectorAll('li[data-id]').forEach(li => {
    li.style.cursor = 'pointer';
    li.addEventListener('mouseenter', () => li.style.textDecoration = 'underline');
    li.addEventListener('mouseleave', () => li.style.textDecoration = '');
    li.addEventListener('click', () => currentRules.get(ruleId)?.onClick?.(li.getAttribute('data-id')));
  });
}

const ruleBuilders = [];

/** Public: register a new rule builder */
/** can add new rules via code with this */
export function registerAlertRule(fn) {
  if (typeof fn === 'function') ruleBuilders.push(fn);
}

function buildDefaultRules(vm) {
  const allJobs = vm.filteredJobsAgainstConfig(); // respects status/HQ filters but ignores pinned

  const pinnedOnlyIncidents = vm.showPinnedIncidentsOnly();
  const pinnedIncidentIds = (vm.config && vm.config.pinnedIncidentIds) ? vm.config.pinnedIncidentIds() : [];
  const pinnedSet = new Set((pinnedIncidentIds || []).map(String));

  const jobKey = (j) => String(j.id?.());
  const isPinnedIncident = (j) => pinnedSet.has(jobKey(j));

  // If pinned-only: alerts should be generated ONLY from pinned incidents.
  const jobs = pinnedOnlyIncidents ? allJobs.filter(isPinnedIncident) : allJobs;

  // --- helpers / predicates used by both pinned + hidden summarisation ---
  const isNew = (j) => (j.statusName && j.statusName() === 'New');
  const isUntaskedActive = (j) =>
    (Array.isArray(j.taskings()) && j.taskings().length === 0) && j.statusName && j.statusName() === 'Active';
  const hasUnackedNotifications = (j) =>
    (Array.isArray(j.unacceptedNotifications()) && j.unacceptedNotifications().length > 0);
  const isUnGeoCoded = (j) => {
    const lat = j.address?.latitude?.();
    const lng = j.address?.longitude?.();
    return lat == null || lng == null;
  };
  const isCompletable = (j) => {
    if (j.statusName && j.statusName() !== 'Active') return false;
    if (j.taskings().length === 0) return false;
    const incompleteTaskings = j.taskings().every(t => t.isComplete?.() === false);
    const someoneDidSomething = j.taskings().some(t => t.isComplete?.() === true);
    if (!incompleteTaskings && someoneDidSomething) return true;
    if (!incompleteTaskings) return false;
    if (!someoneDidSomething) return false;
    return true;
  };

  // --- rules (based on `jobs`, which respects pinnedOnlyIncidents) ---
  const newJobs = jobs.filter(isNew);
  const untasked = jobs.filter(isUntaskedActive);
  const unackedNotifications = jobs.filter(hasUnackedNotifications);
  const unGeoCoded = jobs.filter(isUnGeoCoded);
  const completableJobs = jobs.filter(isCompletable);

  const asItem = j => ({
    id: jobKey(j),
    label: jobKey(j) + ' — ' + j.type() + ' — ' + (j.address?.prettyAddress?.() || '')
  });
  // --- teams with multiple Enroute/Offsite/Onsite taskings ---
  const allTeams = (vm.filteredTeamsAgainstConfig && vm.filteredTeamsAgainstConfig()) || [];
  const multiEnrouteOffsiteTeams = allTeams.filter(team => {
    const active = (team.filteredTaskings ? team.filteredTaskings() : team.taskings());
    const enrouteOrOffsite = active.filter(t => {
      const st = t.currentStatus();
      return st === 'Enroute' || st === 'Offsite' || st === 'Onsite';
    });
    return enrouteOrOffsite.length > 1;
  });

  const asTeamItem = (team) => {
    const active = (team.filteredTaskings ? team.filteredTaskings() : team.taskings());
    const matching = active.filter(t => {
      const st = t.currentStatus();
      return st === 'Enroute' || st === 'Offsite' || st === 'Onsite';
    });
    const breakdown = matching.map(t => {
      const jobId = t.job?.id?.() ?? '?';
      return `${jobId} (${t.currentStatus()})`;
    }).join(', ');
    return {
      id: String(team.id()),
      label: `${team.callsign()} — ${matching.length} active: ${breakdown}`
    };
  };
  // --- teams 5+ min past their ETA/ETC (Tasking.etaOverdueForAlert) ---
  const overdueTaskings = allTeams.flatMap(team =>
    (team.filteredTaskings ? team.filteredTaskings() : team.taskings())
      .filter(t => t.etaOverdueForAlert?.())
      .map(t => ({ team, t, e: t.etaInfo() }))
  ).sort((a, b) => b.e.minutesLate - a.e.minutesLate);

  const asOverdueItem = ({ team, t, e }) => ({
    id: String(team.id()),
    label: `${team.callsign()} — ${t.job?.identifier?.() ?? '?'} — ${e.label}`
  });
  // --- Tasked/Enroute teams whose radio is already at the incident ---
  const geofenceOn = !!vm.config?.onsiteGeofenceAlert?.();
  const unmarkedArrivals = geofenceOn
    ? findUnmarkedArrivals(allTeams, {
      radiusM: Number(vm.config.onsiteGeofenceMetres?.()) || ONSITE_GEOFENCE_DEFAULT_METRES,
      nowMs: etaClockNow(), // re-check every 30 s so stale fixes drop out
    })
    : [];

  const asArrivalItem = ({ team, tasking, metres }) => ({
    id: String(team.id()),
    label: `${team.callsign()} — ${tasking.job?.identifier?.() ?? '?'} (${tasking.currentStatus()}) — ${Math.round(metres)} m away`
  });
  // --- single summary rule for “alerts hidden because incident isn’t pinned” ---
  let hiddenCount = 0;
  if (pinnedOnlyIncidents) {
    const hiddenJobs = allJobs.filter(j => !isPinnedIncident(j));
    const hiddenThatWouldAlert = hiddenJobs.filter(j =>
      isNew(j) || isUntaskedActive(j) || hasUnackedNotifications(j) || isCompletable(j) || isUnGeoCoded(j)
    );

    // count unique incidents (defensive)
    const uniq = new Set(hiddenThatWouldAlert.map(jobKey));
    hiddenCount = uniq.size;
  }

  return [
    ...(pinnedOnlyIncidents && hiddenCount > 0 ? [{
      id: 'hidden-unpinned-summary',
      level: 'info',
      title: 'Alerts hidden (from unpinned incidents)',
      active: true,
      items: [{ id: '__show_all__', label: `Show all incidents (${hiddenCount} hidden)` }],
      count: hiddenCount,
      onClick: (id) => {
        if (id === '__show_all__' && typeof vm.showPinnedIncidentsOnly === 'function') {
          vm.showPinnedIncidentsOnly(false);
        }
      }
    }] : []),

    {
      id: 'new-jobs',
      level: 'warning',
      title: 'Unacknowledged incidents',
      prominent: true,
      active: newJobs.length > 0,
      items: newJobs.slice(0, 10).map(asItem),
      count: newJobs.length,
      onClick: (id) => {
        const found = jobs.find(j => jobKey(j) === id);
        found?.focusAndExpandInList();
      }
    },
    {
      id: 'untasked-jobs',
      level: 'caution',
      title: 'Untasked incidents',
      active: untasked.length > 0,
      items: untasked.slice(0, 10).map(asItem),
      count: untasked.length,
      onClick: (id) => {
        const found = jobs.find(j => jobKey(j) === id);
        found?.focusAndExpandInList();
      }
    },
    {
      id: 'unacked-notifications',
      level: 'danger',
      title: 'Unacknowledged ICEMS notifications',
      active: unackedNotifications.length > 0,
      items: unackedNotifications.slice(0, 10).map(asItem),
      count: unackedNotifications.length,
      onClick: (id) => {
        const found = jobs.find(j => jobKey(j) === id);
        if (found) {
          found.focusAndExpandInList();
          // Also open the timeline modal to show the notifications
          found.attachAndFillTimelineModal?.();
        }
      }
    },
    {
      id: 'completable-jobs',
      level: 'info',
      title: 'Incidents pending completion',
      active: completableJobs.length > 0,
      items: completableJobs.slice(0, 10).map(asItem),
      count: completableJobs.length,
      onClick: (id) => {
        const found = jobs.find(j => jobKey(j) === id);
        found?.focusAndExpandInList();
      }
    },
    {
      id: 'ungeocoded-jobs',
      level: 'caution',
      title: 'Incidents missing geolocation',
      active: unGeoCoded.length > 0,
      items: unGeoCoded.slice(0, 10).map(asItem),
      count: unGeoCoded.length,
      onClick: (id) => {
        const found = jobs.find(j => jobKey(j) === id);
        found?.focusAndExpandInList();
      }
    },
    {
      id: 'overdue-eta-teams',
      level: 'warning',
      title: 'Teams overdue on ETA/ETC',
      active: overdueTaskings.length > 0,
      items: overdueTaskings.slice(0, 10).map(asOverdueItem),
      count: overdueTaskings.length,
      onClick: (id) => {
        const found = allTeams.find(t => String(t.id()) === id);
        found?.focusAndExpandInList?.();
      }
    },
    {
      id: 'multi-enroute-offsite-teams',
      level: 'warning',
      title: 'Teams with multiple Enroute/Offsite/Onsite taskings',
      active: multiEnrouteOffsiteTeams.length > 0,
      items: multiEnrouteOffsiteTeams.slice(0, 10).map(asTeamItem),
      count: multiEnrouteOffsiteTeams.length,
      onClick: (id) => {
        const found = allTeams.find(t => String(t.id()) === id);
        found?.focusAndExpandInList?.();
      }
    },
    {
      id: 'unmarked-arrival-teams',
      level: 'info',
      title: 'Arrived, not marked Onsite',
      active: unmarkedArrivals.length > 0,
      items: unmarkedArrivals.slice(0, 10).map(asArrivalItem),
      count: unmarkedArrivals.length,
      onClick: (id) => {
        // Open the popup of the asset that tripped the geofence
        const hit = unmarkedArrivals.find(a => String(a.team.id()) === id);
        if (hit?.asset?.marker) hit.team.flyToAsset(hit.asset);
        else hit?.team.focusAndExpandInList?.();
      }
    }
  ];
}


/**
 * installAlerts(map, vm)
 * - Adds a Leaflet control
 * - Subscribes via ko.computed to VM changes
 * - Renders rules (defaults + registered)
 */
export function installAlerts(map, vm) {
  const control = createLeafletControl(L);
  control.addTo(map);

  const el = control.getContainer();

  requestAnimationFrame(() => {
    el.classList.add('alerts-root--intro');
    el.addEventListener('animationend', () => {
      el.classList.remove('alerts-root--intro');
    }, { once: true });
  });

  // Ensure we always have the default rules + any external registered rules
  const computeActiveRules = () => {
    const defaults = buildDefaultRules(vm);
    const extra = ruleBuilders.flatMap(b => {
      try { return b(vm) || []; } catch { return []; }
    });
    return [...defaults, ...extra].filter(r => r && r.active);
  };

  ko.computed(() => {
    const rules = computeActiveRules();
    renderRules(el, rules, {
      allowCollapse: !!vm?.config?.alertsCollapsibleRules?.(),
    });
  });

  return { control, registerAlertRule }; // allow caller to register later if desired
}