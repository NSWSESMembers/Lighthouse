/* global $, ko */
// Adds the names of the members who hold each capability to the hover text of
// the team's capability tags on the Team Create, Team Edit and team Incidents
// (/Teams/{id}/Jobs) pages.
//
// Beacon's markup for the tags is the same on all three, but each page keeps
// its members somewhere different, so the caller passes in how to get them.

// Scoped to the team's own capabilities: the people list and the member
// rows use .tag-member-capability too, and those must stay as they are.
var CAPABILITY_TAG_SELECTOR = '[data-bind="foreach: teamCapabilities"] > .tag-member-capability';

// capability is one of Beacon's teamCapabilities entries: { tag, count }.
// Members with an End Time are listed too, because Beacon counts them.
function capabilityHoverText(capability, members) {
  var tag = capability.tag;
  var names = (members || [])
    .map(function (member) { return member && member.Person; })
    .filter(function (person) {
      return person && person.FullName && (person.PersonCapabilityTags || []).some(function (personTag) {
        return personTag && personTag.Id === tag.Id;
      });
    })
    .map(function (person) { return person.FullName; })
    .sort(function (a, b) { return a.localeCompare(b); });

  return [tag.Description + ' (' + capability.count + ')']
    .concat(names.map(function (name) { return '- ' + name; }))
    .join('\n');
}

// The text is built on hover, so it's always current and it survives
// Knockout re-rendering the tags when the members change.
// getMembers is called with the hovered tag's element and returns the members.
function initCapabilityHolders(getMembers) {
  $(document)
    .off('mouseenter.lighthouseCapabilityHolders', CAPABILITY_TAG_SELECTOR)
    .on('mouseenter.lighthouseCapabilityHolders', CAPABILITY_TAG_SELECTOR, function () {
      // Has to be the page's own ko - another copy can't see Beacon's bindings.
      var capability = ko.dataFor(this);
      if (!capability || !capability.tag) return;

      var text = capabilityHoverText(capability, getMembers(this));
      // On the whole tag as well as its text, so hovering the icon works too.
      $(this).attr('title', text).find('.tag-text').attr('title', text);
    });
}

module.exports = {
  capabilityHoverText: capabilityHoverText,
  initCapabilityHolders: initCapabilityHolders,
};
