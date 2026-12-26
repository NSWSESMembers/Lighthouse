/* global ko */
//team incidents page (/Teams/{id}/Jobs)

var capabilityHolders = require('../../lib/teamCapabilityHolders.js');

// ---- Capabilities hover ----
// Lists who holds each capability - see lib/teamCapabilityHolders.js.
// This page has no global viewmodel, so get it from the hovered tag.
capabilityHolders.initCapabilityHolders(function (tagElement) {
  return ko.unwrap(ko.contextFor(tagElement).$root.teamMembers);
});
