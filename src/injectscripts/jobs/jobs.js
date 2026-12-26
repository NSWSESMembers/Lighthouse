/* global contentViewModel, $, ko, urls, user, lighthouseUrl, filterDataForExport */
window.FinaliseSelected = function FinaliseSelected(words, beaconStringDate) { // Never ever use the following function for any purpose.
  if (!confirm("WARNING - Never ever use the following function for any purpose!\nAre you absolutely sure you want to proceed?")) {
    return false;
  }
  console.log("Man will someone be cranky with you!");
  contentViewModel.selectedJobs.peek().forEach(function(d) {
    contentViewModel.JobManager.FinaliseJob(d, words, beaconStringDate, (function(_d) {
      console.log("OK")
    }), (function(_d) {
      console.log("Fail")
    }), (function(_d) {
      console.log("always")
    }));
  });
}



/**
 * Loops through anchor tags with the class "lh-update-filter" and a "data-page" attribute.
 * Creates a Function to set the link's HREF, with the required parameters, and attaches same to the link to be executed on click and mouseenter
 * @param {mixed} index - The index from the $.each() call. Ignored.
 * @param {string} buttonSelector - A jQuery selector identifying the button
 */
$('a.lh-update-filter[data-page]').each(function(index, lighthouseButton) {
  $(lighthouseButton)
    .on("click", function() {
      window.postMessage({
        type: "FROM_PAGE_UPDATE_API_TOKEN",
        host: urls.Base,
        token: user.accessToken,
        tokenexp: user.expiresAt,
      }, "*");
      var exports = JSON.parse(filterDataForExport());
      var $t = $(this);
      var lighthousePageName = $t.data('page');
      var h = lighthouseUrl + "pages/" + lighthousePageName + ".html?userId=" + user.Id + "&host=" + urls.Base + "&source=" + location.origin + "&start=" + encodeURIComponent(exports.StartDate) + "&end=" + encodeURIComponent(exports.EndDate);
      if (Object.prototype.hasOwnProperty.call(exports, "Hq"))
        h += "&hq=" + exports.Hq;
      $t.attr('href', h);
      $t.attr('target', "_blank");
    });
});

// Teams column: the teams assigned to each incident on the register.
(function showAssignedTeams() {
  // Tasked, Enroute, Onsite, Offsite, Complete. Not Untasked (2) or CalledOff (7).
  const ASSIGNED_STATUS_IDS = [1, 3, 4, 5, 6];
  const PAGE_SIZE = 100;

  const vm = contentViewModel;
  const $table = $('#jobRegisterTable');
  let teamsByJob = new Map();
  let latestLoad = 0;

  // JobId -> its taskings, in Beacon's tasking order
  function groupByJob(taskings) {
    const grouped = new Map();
    taskings.forEach((tasking) => {
      if (!grouped.has(tasking.JobId)) grouped.set(tasking.JobId, []);
      grouped.get(tasking.JobId).push(tasking);
    });
    grouped.forEach((list) => list.sort((a, b) => a.Sequence - b.Sequence));
    return grouped;
  }

  // Same markup as Beacon's expanded row. .text() keeps callsigns from being read as HTML.
  function teamBadge(tasking, index) {
    const colour = vm.teamStatusColor(tasking);
    return $('<span class="team-status-inner-span"></span>').append(
      $('<span class="team-status-index"></span>').text(index + 1).css('background', colour),
      $('<span class="team-status-text"></span>')
        .text(tasking.TeamCallsign + ' - ' + tasking.CurrentStatus)
        .css('color', colour),
    );
  }

  function draw() {
    const $status = $table.find('#orderByStatus');
    if (!$table.find('th.lh-job-teams').length) {
      $status.after('<th class="lh-job-teams">Teams</th>');
    }
    const statusIndex = $status.index();
    const columnCount = $table.find('thead th').length;

    $table.find('tbody > tr').each(function () {
      // Details row. It's bound to the incident too, so tell it apart by id.
      if (this.id.startsWith('table-row-expand-')) {
        this.cells[0].colSpan = columnCount;
        return;
      }
      if (this.cells.length < columnCount - 1) return; // loading row

      const job = ko.dataFor(this);
      if (!job || !job.Id) return;

      let $cell = $(this).children('td.lh-job-teams');
      if (!$cell.length) {
        $cell = $('<td class="lh-job-teams"></td>').insertAfter(this.cells[statusIndex]);
      }
      $cell.empty();
      const teams = teamsByJob.get(job.Id) || [];
      if (teams.length) {
        $('<div class="team-status-container"></div>').append(teams.map(teamBadge)).appendTo($cell);
      }
    });
  }

  async function load() {
    const thisLoad = ++latestLoad;
    const jobIds = vm.currentJobs.peek().map((job) => job.Id);
    if (!jobIds.length) return;

    try {
      await null; // several changes to the list in one go only need one search
      if (thisLoad !== latestLoad) return;

      const taskings = [];
      for (let page = 1; ; page++) {
        const res = await vm.TaskingManager.Search({
          JobIds: jobIds,
          StatusIds: ASSIGNED_STATUS_IDS,
          ViewModelType: 2, // the small one that includes JobId
          SortColumn: 'sequence',
          SortOrder: 'asc',
          PageIndex: page,
          PageSize: PAGE_SIZE,
        });
        if (thisLoad !== latestLoad) return; // the list changed while this was loading
        taskings.push(...res.Results);
        if (!res.Results.length || taskings.length >= res.TotalItems) break;
      }
      teamsByJob = groupByJob(taskings);
      draw();
    } catch (err) {
      console.error('Lighthouse: could not load teams for the Incident Register', err);
    }
  }

  function refresh() {
    draw(); // put the cells back straight away, so columns stay lined up
    load();
  }

  vm.currentJobs.subscribe(refresh);
  refresh(); // the list may have loaded before this script did
})();



//More pageination choices! --currently broken due to beacon not returning more than 250 per page--
// contentViewModel.pageSizeChoices.push(200);
// contentViewModel.pageSizeChoices.push(500);
// contentViewModel.pageSizeChoices.push(1000);

// var saved = utility.getPrimitiveFromLocalStorage(contentViewModel.localStorageKeys.PageSize);
// var selected = contentViewModel.selectedPageSizeChoice.peek();

// console.log("saved:"+saved);
// console.log("selected:"+selected);
// if( saved != selected ){
//   console.log("Fixing page size difference");
//   contentViewModel.selectedPageSizeChoice(saved);
// }
