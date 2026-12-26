/* global ko, lighthouseUrl, masterViewModel, $, moment, user, urls, jobId, Enum */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
var DOM = require('jsx-dom-factory').default;
var _ = require('underscore');
var L = require('leaflet');
var ReturnTeamsActiveAtLHQ = require('../../lib/getteams.js');
var vincenty = require('../../lib/vincenty.js');
var esri = require('esri-leaflet');
var chroma = require('chroma-js');
import BeaconClient from '../../shared/BeaconClient.js';
import { pickHeadquarters } from '../../shared/pickHeadquarters.js';
import { radioLogTime } from '../../lib/radioLogTime.js';
import AmazonLocationRouter from "../../shared/als.js";
import { createPageSimulation } from '../../shared/cadenceSimulationPage.js';
import {
  simulationLabel,
  sameSimulation,
  selectionForHq,
  isSimulationUnavailable,
} from '../../shared/cadenceSimulation.js';


require('leaflet-easybutton');
require('leaflet-routing-machine');
require('leaflet-svg-shape-markers');
require('leaflet/dist/leaflet.css');

console.log('Running inject script');


//track if shift is held down for the form submit shortcut in instant radio logs
var shiftKeyHeld = false;
window.onkeyup = function (e) {
  shiftKeyHeld = e.shiftKey
}
window.onkeydown = function (e) {
  shiftKeyHeld = e.shiftKey
}
///

//webpack fucks this right up. Ive manually copied the images overlay
//TODO: Sam fix the webpack script
whenLighthouseIsReady(function () {
  L.Icon.Default.imagePath = `${lighthouseUrl}icons/`;
});

var assetMap; //global map holder
var assetMapRenderAtTime;
var assetMapRenderTimer;

// CADence simulated exercises (Train and Test Beacon only). While one is
// chosen on the CADence Simulated Exercise page, the map's radio positions
// come from the exercise instead of Beacon (see shared/cadenceSimulationPage.js):
// from the copy for the job's own HQ, which may not be the chosen one, since
// each HQ in a group exercise has its own copy with teams of the same
// callsigns. A job in an HQ with no copy keeps the live feed.
// assetMapSimulation is what the drawn map came from: undefined while nothing
// is drawn, null for the live feed, otherwise the exercise copy.
var simulatedExercise = createPageSimulation({
  host: function () {
    return typeof urls !== 'undefined' ? urls.Base : null;
  },
});
var assetMapSimulation;

// The copy of the chosen exercise for this job's HQ, or null for the live feed.
function jobSimulation(selection) {
  var assigned = masterViewModel.entityAssignedTo;
  var entity = assigned && typeof assigned.peek === 'function' ? assigned.peek() : null;
  return selectionForHq(selection, entity ? entity.Id : null);
}

// Redraw if the drawn map no longer shows what it should.
function redrawIfSimulationChanged(selection) {
  if (assetMapSimulation === undefined || sameSimulation(jobSimulation(selection), assetMapSimulation)) return;
  $('#assetLocationButtonRefresh').trigger('click');
}

// An exercise was chosen, switched, stopped or ended: redraw from the new
// feed, so the map doesn't keep showing what's no longer chosen.
simulatedExercise.onChange(redrawIfSimulationChanged);

// The job moved to another HQ, which may have another copy or none.
if (masterViewModel.entityAssignedTo && typeof masterViewModel.entityAssignedTo.subscribe === 'function') {
  masterViewModel.entityAssignedTo.subscribe(function () {
    redrawIfSimulationChanged(simulatedExercise.latest());
  });
}

// Cache of the most recent getJobResponseSummary() result, so the create-team
// picker modal (opened well after the popover fetch, from either the
// Available or ActivationAccepted "Create Team" button) can read both
// categories' names without re-fetching.
var lastResponseSummary = null;

//if ops logs update
masterViewModel.notesViewModel.opsLogEntries.subscribe(lighthouseDictionary);

//if messages update
masterViewModel.messagesViewModel.messages.subscribe(lighthouseDictionary);

//if the ETA inputs are visable
masterViewModel.teamsViewModel.jobTeamStatusBeingUpdated.subscribe(lighthouseETA);

//if the ETA time changes
masterViewModel.teamsViewModel.jobTeamStatusEstimatedCompletion.subscribe(lighthouseETAFromNow);

//if tasking update

//Force the tasking function to last in the stack of subscribers for this.
//Prevents the UI redrawing AFTER the icons have been set, meaning they get removed
//https://stackoverflow.com/questions/779379/why-is-settimeoutfn-0-sometimes-useful
masterViewModel.teamsViewModel.taskedTeams.subscribe(function () {
  setTimeout(lighthouseTasking, 0);
});

// The myavailability/incident Lambda only has data for production Beacon
// (apibeacon.ses.nsw.gov.au) - trainbeacon/devbeacon jobIds don't exist in
// that database. Gate on urls.Base (the API root Beacon's own page is
// talking to) so we never send a real request outside prod.
function isProductionBeaconApi() {
  return typeof urls !== 'undefined' && typeof urls.Base === 'string' &&
    urls.Base.indexOf('apibeacon.ses.nsw.gov.au') !== -1;
}

// Assumes Beacon's jobId is the same value as `activationId` in the mams
// database (View_ActivationRequest) - if gems come back empty/wrong for a
// job you know has responses, that assumption is the first thing to check.
function getJobResponseSummary(jobId, cb) {
  if (!isProductionBeaconApi()) {
    // Non-prod Beacon (trainbeacon/devbeacon/local) - don't call the real
    // Lambda, just show obviously-fake placeholder data so the widget is
    // still visible for UI testing.
    cb(null, {
      closed: false,
      categories: {
        ActivationAccepted: { Count: 1, Names: [{ MemberId: -1, Name: 'Fake Test Member' }] },
        Available: { Count: 2, Names: [{ MemberId: -2, Name: 'Fake Test Member' }, { MemberId: -3, Name: 'Fake Test Member 2' }] },
        Conditional: { Count: 1, Names: [{ MemberId: -4, Name: 'Fake Test Member' }] },
        Unavailable: { Count: 1, Names: [{ MemberId: -5, Name: 'Fake Test Member' }] },
        Unset: { Count: 5, Names: [] },
      },
    });
    return;
  }

  $.ajax({
    url: 'https://lambda.lighthouse-extension.com/myavailability/incident',
    method: 'GET',
    data: { activationId: jobId },
    beforeSend: function (n) {
      n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
    },
    dataType: 'json',
    success: function (data) {
      cb(null, data);
    },
    error: function (xhr, status, error) {
      cb(error);
    },
  });
}

// Shows on hover (as a preview) and pins open on click so it stays visible
// after the mouse leaves - click again, or click anywhere outside the gem
// and its popover, to unpin/close it. Uses a manual trigger and drives
// show/hide ourselves so click-to-pin and hover-preview don't fight each
// other the way combining Bootstrap's built-in "hover click" triggers does.
function initGemPopover($gem, options) {
  $gem.data('lighthouse-pinned', false);
  $gem.popover(_.extend({}, options, { trigger: 'manual' }));

  $gem.off('.lighthouseGem');

  var hideTimer = null;
  function cancelHide() {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  }
  function scheduleHide() {
    cancelHide();
    hideTimer = setTimeout(function () {
      if (!$gem.data('lighthouse-pinned')) {
        $gem.popover('hide');
      }
    }, 200);
  }

  $gem.on('mouseenter.lighthouseGem', function () {
    cancelHide();
    $gem.popover('show');
  });
  // The popover panel itself is a separate element appended to <body>, not
  // a child of the gem - moving the mouse from the gem into the panel is a
  // real mouseleave on the gem, so without this the popover would vanish
  // the instant the cursor crosses into it. Track hover on the panel too
  // (bound once it actually exists, via shown.bs.popover) and use a short
  // delay before hiding so crossing the gap between the two is forgiving.
  $gem.on('shown.bs.popover.lighthouseGem', function () {
    var popoverInstance = $gem.data('bs.popover');
    var $tip = popoverInstance && (popoverInstance.$tip || (popoverInstance.tip && popoverInstance.tip()));
    if ($tip && $tip.length) {
      $tip.off('.lighthouseGem');
      $tip.on('mouseenter.lighthouseGem', cancelHide);
      $tip.on('mouseleave.lighthouseGem', scheduleHide);
    }
  });
  $gem.on('mouseleave.lighthouseGem', scheduleHide);
  $gem.on('click.lighthouseGem', function (e) {
    e.stopPropagation();
    cancelHide();
    var pinned = !$gem.data('lighthouse-pinned');
    $gem.data('lighthouse-pinned', pinned);
    $gem.popover(pinned ? 'show' : 'hide');
  });

  // Popovers initialized while the cursor is already sitting over the gem
  // (very likely right as the async data load finishes) miss the next
  // mouseenter - show immediately in that case.
  if ($gem.is(':hover')) {
    $gem.popover('show');
  }
}

// Click anywhere outside a pinned gem/popover unpins and closes it.
$(document).off('click.lighthouseGemsDismiss').on('click.lighthouseGemsDismiss', function (e) {
  var $target = $(e.target);
  if ($target.closest('.lighthouse-response-gem').length || $target.closest('.popover').length) {
    return;
  }
  $('.lighthouse-response-gem').each(function () {
    var $g = $(this);
    if ($g.data('lighthouse-pinned')) {
      $g.data('lighthouse-pinned', false);
      $g.popover('hide');
    }
  });
});

// Delegated (popover content is only in the DOM while shown, so this can't
// bind directly): opens the create-team picker modal, pre-ticked for
// whichever category's button was clicked, with the other category's list
// available too but left unticked.
$(document).off('click.lighthouseCreateTeam').on('click.lighthouseCreateTeam', '.lighthouse-create-team-btn', function (e) {
  e.stopPropagation();
  if (!lastResponseSummary || !lastResponseSummary.categories) return;

  var clickedCategory = $(this).data('category');
  var categories = lastResponseSummary.categories;

  renderCreateTeamPickerList(
    '#lighthouseCreateTeamPickerAccepted',
    categories.ActivationAccepted && categories.ActivationAccepted.Names,
    clickedCategory === 'ActivationAccepted',
  );
  renderCreateTeamPickerList(
    '#lighthouseCreateTeamPickerAvailable',
    categories.Available && categories.Available.Names,
    clickedCategory === 'Available',
  );
  renderCreateTeamPickerList(
    '#lighthouseCreateTeamPickerConditional',
    categories.Conditional && categories.Conditional.Names,
    clickedCategory === 'Conditional',
  );

  // Close the popover the button lives in so it doesn't sit open behind the modal.
  $('.lighthouse-response-gem').each(function () {
    var $g = $(this);
    $g.data('lighthouse-pinned', false);
    $g.popover('hide');
  });

  $('#lighthouseCreateTeamPickerModal').modal();
});

// Fills in the response-count gems (below the Incident Details header,
// built by contentscripts/jobs/view.js) and wires up hover popovers
// listing the names of the people in each category. Once the activation
// is closed, real counts/names still show - a lock icon on the row and a
// note in each popover just indicate the activation is closed.
function lighthouseResponseGems() {
  var gemSelectorsByCategory = {
    ActivationAccepted: '#lighthouse-gem-activationaccepted',
    Available: '#lighthouse-gem-available',
    Conditional: '#lighthouse-gem-conditional',
    Unavailable: '#lighthouse-gem-unavailable',
    Unset: '#lighthouse-gem-unset',
  };

  var $gemsRow = $('#lighthouse-response-gems');
  $gemsRow.addClass('is-loading');

  getJobResponseSummary(jobId, function (err, summary) {
    $gemsRow.removeClass('is-loading');
    if (err || !summary) return;

    lastResponseSummary = summary;

    var isClosed = !!summary.closed;
    $gemsRow.toggleClass('is-closed', isClosed);
    if (isClosed && $gemsRow.find('.lighthouse-response-gems-closed-icon').length === 0) {
      $gemsRow.prepend('<em class="fa fa-lock lighthouse-response-gems-closed-icon" title="Activation closed"></em>');
    }

    _.each(gemSelectorsByCategory, function (selector, category) {
      var $gem = $(selector);
      if ($gem.length === 0) return;

      var title = '<img src="' + lighthouseUrl + 'icons/lh-black.png" style="width:14px;vertical-align:middle;margin-right:5px" />myAvailability: ' +
        category.replace(/([a-z])([A-Z])/g, '$1 $2');
      var data = (summary.categories && summary.categories[category]) || { Count: 0, Names: [] };

      $gem.text(data.Count);

      var MAX_NAMES_SHOWN = 20;
      var namesHtml = data.Names && data.Names.length
        ? '<ul class="lighthouse-response-gem-names">' + _.map(data.Names.slice(0, MAX_NAMES_SHOWN), function (person) {
            // MemberId travels with each entry for future use (e.g. linking
            // to a profile) but is deliberately not rendered here.
            return '<li data-member-id="' + _.escape(person.MemberId) + '">' + _.escape(person.Name) + '</li>';
          }).join('') +
          (data.Names.length > MAX_NAMES_SHOWN
            ? '<li><em>+' + (data.Names.length - MAX_NAMES_SHOWN) + ' more</em></li>'
            : '') +
          '</ul>'
        : '<em>No responses</em>';

      var closedNote = isClosed ? '<div class="lighthouse-response-gem-closed-note"><em>Activation closed</em></div>' : '';

      // Quick path from "who's accepted/available/conditional" into a new
      // team - only makes sense for those three gems, only when there's
      // someone to add, and only for users who could actually create a
      // team in the first place. Opens the picker modal (below) pre-ticked
      // for whichever category's button was clicked, rather than
      // navigating straight off with just that category's names.
      var createTeamButtonHtml = '';
      if ((category === 'ActivationAccepted' || category === 'Available' || category === 'Conditional') && data.Names && data.Names.length && user.isInRole(Enum.Role.TeamManagement.Id)) {
        createTeamButtonHtml = '<div class="lighthouse-create-team-btn-wrap">' +
          '<button type="button" class="btn btn-xs btn-primary lighthouse-create-team-btn" data-category="' +
          _.escape(category) + '">Create Team</button></div>';
      }

      initGemPopover($gem, {
        placement: 'bottom',
        trigger: 'hover',
        html: true,
        title: title,
        content: closedNote + namesHtml + createTeamButtonHtml,
        container: 'body',
      });
    });
  });
}

whenJobIsReady(function () {
  lighthouseResponseGems();
});

// Lets the user tick/untick individual people from the Available and
// Accepted lists before committing to a team, rather than the old
// behaviour of jumping straight to /Teams/Create with a single category's
// names. Built once and appended to <body> below; the two <ul>s are filled
// in each time it's opened (see the .lighthouse-create-team-btn handler
// above and renderCreateTeamPickerList()).
function buildCreateTeamPickerModal() {
  return (
    <div class="modal fade" id="lighthouseCreateTeamPickerModal" role="dialog" style="display: none;">
      <div class="modal-dialog modal-lg">
        <div class="modal-content">
          <div class="modal-header">
            <button type="button" class="close" data-dismiss="modal" aria-hidden="true">×</button>
            <h4 class="modal-title"><img id="lighthouseCreateTeamPickerLogo" style="width:18px;vertical-align:middle;margin-right:6px" /> Create Team from MyAvailability Responses</h4>
          </div>
          <div class="modal-body">
            <div class="row">
              <div class="col-sm-4">
                <h5>Accepted</h5>
                <ul class="lighthouse-create-team-picker-list" id="lighthouseCreateTeamPickerAccepted"></ul>
              </div>
              <div class="col-sm-4">
                <h5>Available</h5>
                <ul class="lighthouse-create-team-picker-list" id="lighthouseCreateTeamPickerAvailable"></ul>
              </div>
              <div class="col-sm-4">
                <h5>Conditional</h5>
                <ul class="lighthouse-create-team-picker-list" id="lighthouseCreateTeamPickerConditional"></ul>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-default" data-dismiss="modal">Cancel</button>
            <button type="button" class="btn btn-primary" id="lighthouseCreateTeamPickerSubmit">Prefill Team Creation</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function renderCreateTeamPickerList(listSelector, people, checked) {
  var $list = $(listSelector);
  if (!people || !people.length) {
    $list.html('<li><em>No responses</em></li>');
    return;
  }
  $list.html(_.map(people, function (person) {
    return '<li><label><input type="checkbox" class="lighthouse-create-team-picker-checkbox" data-member-id="' +
      _.escape(person.MemberId) + '"' + (checked ? ' checked' : '') + '> ' +
      _.escape(person.Name) + '</label></li>';
  }).join(''));
}

var createTeamPickerModal = buildCreateTeamPickerModal();
$('body').append(createTeamPickerModal);

// This modal is built and appended at module load time, before lighthouseUrl
// (set async via postMessage from the content script) is guaranteed to
// exist yet - baking it straight into the JSX above like the gem popovers
// do risked a ReferenceError. Fill the logo in once it's actually ready.
whenLighthouseIsReady(function () {
  $(createTeamPickerModal)
    .find('#lighthouseCreateTeamPickerLogo')
    .attr('src', lighthouseUrl + 'icons/lh-black.png');
});

// Same navigation the old direct button used - lhmembers/lhentityid picked
// back up by teams/create.js's inject script - just built from whichever
// checkboxes are ticked across both lists instead of one fixed category.
$(createTeamPickerModal)
  .find('#lighthouseCreateTeamPickerSubmit')
  .click(function () {
    var memberIds = _.map($('.lighthouse-create-team-picker-checkbox:checked'), function (el) {
      return $(el).data('member-id');
    });
    if (!memberIds.length) return;

    var entityId = masterViewModel.entityAssignedTo.peek() ? masterViewModel.entityAssignedTo.peek().Id : null;
    window.open(
      '/Teams/Create?lhmembers=' + escape(JSON.stringify(memberIds)) + '&lhentityid=' + escape(entityId),
      '_blank',
    );
    $('#lighthouseCreateTeamPickerModal').modal('hide');
  });

function lighthouseETAFromNow() {
  var future = moment(masterViewModel.teamsViewModel.jobTeamStatusEstimatedCompletion.peek());
  var now = moment();
  var totalHours = future.diff(now, 'hours');
  var totalMinutes = Math.ceil(future.diff(now, 'minutes'));
  var clearMinutes = Math.ceil(totalMinutes % 60);
  $('#quickETAtext').text('In ' + totalHours + ' hours and ' + clearMinutes + ' minutes');
}

function lighthouseETA() {
  setTimeout(function () {
    const addToTime = (addMins, where) => {
      var timeInput = $(where)
        .parent('div')
        .parent('div')
        .parent('div')
        .find(
          "input[data-bind$=\"datetimepicker: $parent.jobTeamStatusEstimatedCompletion, attr: {placeholder: $parent.jobTeamStatusTypeBeingUpdated() ? ($parent.jobTeamStatusTypeBeingUpdated().Id == Enum.JobTeamStatusType.Enroute.Id ? 'ETA' : 'ETC') : '' }\"]",
        );
      var current = moment();
      if (timeInput.val() != '') {
        current = moment(timeInput.val(), 'DD/MM/YYYY HH:mm');
      }
      var future = current.clone();
      future.add(addMins, 'm');
      masterViewModel.teamsViewModel.jobTeamStatusEstimatedCompletion(future);
    };

    //dont draw for offsite
    if (masterViewModel.teamsViewModel.jobTeamStatusTypeBeingUpdated().Id != 5) {
      $('a[data-bind$="loadingButton: $parent.updatingJobTeamStatus, click: $parent.updateJobTeamStatus"]').each(
        function (k, v) {
          //there can only be one, but why not handle more than one incase

          var buttons = return_quicketarow();
          var text = return_quicketamoment();

          $('div[data-bind$="validationElement: $parent.jobTeamStatusEstimatedCompletion"].input-group').after(text);

          $(buttons)
            .find('#1min')
            .click(function () {
              addToTime(1, v, text);
            });
          $(buttons)
            .find('#5min')
            .click(function () {
              addToTime(5, v, text);
            });
          $(buttons)
            .find('#10min')
            .click(function () {
              addToTime(10, v, text);
            });
          $(buttons)
            .find('#15min')
            .click(function () {
              addToTime(15, v, text);
            });
          $(buttons)
            .find('#30min')
            .click(function () {
              addToTime(30, v, text);
            });
          $(buttons)
            .find('#60min')
            .click(function () {
              addToTime(60, v, text);
            });
          $(v).before(buttons);
        },
      );
    }
  }, 0);
}

function lighthouseTasking() {
  whenLighthouseIsReady(function () {
    console.log('Tasking Changes, adding buttons where needed per team');
    ///Horrible nasty code for untasking

    $("a[data-bind=\"attr: {href: '/Teams/' + Team.Id + '/Edit'}, text: Team.Callsign\"").each(function (k, v) {
      //for every dom that shows team name
      if ($(v).parent().find('#message').length == 0) {
        //check for an existing msg button
        let DOMCallsign = $(this)[0].href.split('/')[4];
        //for every tasked team
        $.each(masterViewModel.teamsViewModel.taskedTeams.peek(), function (k, vv) {
          //match against this DOM
          if (vv.Team.Id == DOMCallsign && vv.Team.Members.length) {
            //attach a sms button
            let msg = return_message_button();
            $(v).after(msg);

            //click function
            $(msg).click(function () {
              event.stopImmediatePropagation();
              var tightarray = [];
              vv.Team.Members.map(function (member) {
                tightarray.push(member.Person.Id);
              });
              window.open(
                '/Messages/Create?jobId=' + escape(jobId) + '&lhquickrecipient=' + escape(JSON.stringify(tightarray)),
                '_blank',
              );
            });
          }
        });
      } else {
        console.log('already has a sms button');
      }
    });

    $('div.widget-content div.list-group div.list-group-item.clearfix div.col-xs-6.small.text-right').each(function (
      k,
      v,
    ) {
      //for every team dom
      if ($(v).parent().find('#untask').length == 0) {
        //check for an existing untask button

        //pull out the call sign and the status
        let DOMCallsign = $(this)[0].parentNode.children[0].children[0].href.split('/')[4];
        let DOMStatus = $(this)[0].parentNode.children[1].innerText.split(' ')[0];
        //for every tasked team
        $.each(masterViewModel.teamsViewModel.taskedTeams.peek(), function (k, vv) {
          //match against this DOM
          if (vv.Team.Id == DOMCallsign && vv.CurrentStatus == DOMStatus && vv.CurrentStatusId == 1) {
            //only show for tasking that can be deleted (tasked only)
            //attached a X button if its matched and deletable
            let untask = return_untask_button();
            $(v).append(untask);

            //click function
            $(untask).click(function () {
              event.stopImmediatePropagation();
              untaskTeamFromJob(vv.Team.Id, jobId, vv.Id); //untask it
            });
          }
        });
      } else {
        console.log('already has untask button');
      }
    });
  })
}

//call on run
lighthouseDictionary();

//Watch the whole RFA form for changes to messages
editRfaFormDOMWatcher();

//Watch the timeline for changes
lighthouseTimelineTPlusWatchers();

//call when the address exists
whenLighthouseIsReady(function () {
  whenJobIsReady(function () {
    
    if (typeof masterViewModel.geocodedAddress.peek() != 'undefined') {
      if (
        masterViewModel.geocodedAddress.peek().Latitude != null ||
        masterViewModel.geocodedAddress.peek().Longitude != null
      ) {
        window.postMessage(
          {
            type: 'FROM_PAGE_LHQ_DISTANCE',
            lat: masterViewModel.geocodedAddress.peek().Latitude,
            lng: masterViewModel.geocodedAddress.peek().Longitude,
          },
          '*',
        );
      }
    }

    if (masterViewModel.latitude.peek() == null && masterViewModel.longitude.peek() == null) {
      $('#nearest-lhq-text').text('Address not geocoded');
    }

    //assetLocationButtonOn clicky clicky if saved
    let assetLocationSavedState = localStorage.getItem('LighthouseJobViewAssetLocationButton');

    if (assetLocationSavedState == 'all' || assetLocationSavedState == null) {
      assetLocationButtonAll();
    } else if (assetLocationSavedState == 'active') {
      assetLocationButtonActiveOnly();
    } else if (assetLocationSavedState == 'filter') {
      assetLocationButtonFiltered(true);
    }
  });
});
let quickTask = return_quicktaskbutton();
let quickSector = return_quicksectorbutton();
let quickCategory = return_quickcategorybutton();
let quickRadioLog = return_quickradiologbutton();
let quickMessage = return_quickmessagebutton();

let instantRadiologModal = return_quickradiologmodal();

// The assets for the map and the asset filter: Beacon's feed, with the radio
// positions from the job HQ's copy of the chosen CADence exercise, if any.
// Resolves { assets, simulation }, simulation being that copy or null.
function fetchJobAssets() {
  return simulatedExercise.current().then(function (selection) {
    var simulation = jobSimulation(selection);
    return BeaconClient.asset
      .filter([], {
        host: urls.Base,
        userId: user.Id,
        token: user.accessToken,
        simulation: simulation ? { exerciseId: simulation.exerciseId, copyId: simulation.copyId } : null,
      })
      .then(
        function (assets) {
          return { assets: assets, simulation: simulation };
        },
        function (error) {
          // Say which feed failed, so the map still redraws when LAD changes.
          if (error && typeof error === 'object') error.lighthouseSimulation = simulation;
          throw error;
        },
      );
  });
}

// Remember what the map was drawn from (see assetMapSimulation), and redraw
// if LAD (or the job's HQ) changed while the assets were loading.
function trackMapSimulation(simulation) {
  assetMapSimulation = simulation;
  if (!sameSimulation(simulation, jobSimulation(simulatedExercise.latest()))) {
    setTimeout(function () {
      $('#assetLocationButtonRefresh').trigger('click');
    }, 0);
  }
}

// Note under the map when its positions are simulated.
function noteMapSimulation(simulation) {
  // The draw worked, so an error from an earlier one no longer applies.
  $('#map-errors').css('visibility', 'hidden');
  var note = $('#asset-simulated-note');
  if (simulation) {
    note
      .empty()
      .append(
        'Simulated locations from the CADence exercise ',
        $('<strong>').text(simulationLabel(simulation)),
        ', shown in place of radio positions.',
      )
      .show();
  } else {
    note.hide().empty();
  }
  trackMapSimulation(simulation);
}

function assetMapErrorText(error) {
  if (error && error.name === 'SimulationFeedError') {
    return isSimulationUnavailable(error)
      ? "The CADence exercise service didn't accept your Beacon sign-in, so simulated locations can't be shown."
      : "Couldn't load the simulated exercise locations. Refresh to try again.";
  }
  return error;
}

function renderNearestAssets({ teamFilter, activeOnly, resultsToDisplay, cb }) {
  if (!masterViewModel.geocodedAddress.peek().Latitude && !masterViewModel.geocodedAddress.peek().Longitude) {
    $('#nearest-asset-geoerror').show();
    $('#nearest-asset-box').show();
    $('#nearest-asset-table').hide();
    if (!$('#asset-map')[0]._leaflet_id) {
      console.log('Map doesnt exist, creating');
      assetMap = L.map('asset-map', {
        zoomSnap: 0.5,
      }).setView([-32.163191, 147.032179], 6); //geo middle of NSW
      L.control.scale().addTo(assetMap);
      esri.basemapLayer('Topographic', { ignoreDeprecationWarning: true }).addTo(assetMap);
    }

    //ask the bg for a the gps of the assied unit
    window.postMessage(
      {
        type: 'FROM_PAGE_ASSIGNEDLHQ',
        lhq: masterViewModel.entityAssignedTo.peek(),
      },
      '*',
    );

    //map the answer to the assigned LHQ
    window.addEventListener('message', function (event) {
      // We only accept messages from background
      if (event.source !== window) return;
      if (event.data.type) {
        if (event.data.type === 'assignedLHQ') {
          assetMap.setView([event.data.latitude, event.data.longitude], 13);
        }
      }
    });
    cb && cb();
  } else {
    //stuff that needs to persist
    //$('#asset-map').show() //really deosnt like been hidden when you draw it
    $('#nearest-asset-box').show();
    if (!$('#asset-map')[0]._leaflet_id) {
      console.log('Map doesnt exist, creating');
      assetMap = L.map('asset-map', {
        zoomSnap: 0.5,
      }).setView(
        [masterViewModel.geocodedAddress.peek().Latitude, masterViewModel.geocodedAddress.peek().Longitude],
        13,
      );
      L.control.scale().addTo(assetMap);

      esri.basemapLayer('Topographic', { ignoreDeprecationWarning: true }).addTo(assetMap);

      //keep the job marker ontop of everything else
      assetMap.createPane('jobMarker');
      assetMap.getPane('jobMarker').style.zIndex = 650;
    }

    assetMapRenderAtTime = moment();
    $('#asset-draw-time').html(`Map last updated: ${moment().diff(assetMapRenderAtTime, 'seconds')}s ago`);

    assetMapRenderTimer = setInterval(function () {
      $('#asset-draw-time').html(`Map last updated: ${moment().diff(assetMapRenderAtTime, 'seconds')}s ago`);
      if (moment().diff(assetMapRenderAtTime, 'seconds') >= 60) {
        $('#asset-draw-time').css('color', 'red');
      } else {
        $('#asset-draw-time').css('color', 'black');
      }
    }, 10000);

    var menuButton = L.easyButton('fa-crosshairs fa-lg', function (_btn, _map) {
      assetMap.setView(
        [masterViewModel.geocodedAddress.peek().Latitude, masterViewModel.geocodedAddress.peek().Longitude],
        13,
      );
    });
    menuButton.addTo(assetMap);

    var mapMarkers = [];
    if (!activeOnly && typeof teamFilter == 'undefined') {
      //only show LHQ's when in all mode
      window.postMessage({ type: 'FROM_PAGE_LHQS' }, '*');
    }
    window.addEventListener('message', function (event) {
      // We only accept messages from background
      if (event.source !== window) return;

      if (event.data.type) {
        if (event.data.type === 'lhqs') {
          if (event.data.data && event.data.data.features) {
            let hqDistances = [];
            event.data.data.features.forEach(function (v) {
              v.distance =
                vincenty.distVincenty(
                  v.properties.POINT_Y,
                  v.properties.POINT_X,
                  masterViewModel.geocodedAddress.peek().Latitude,
                  masterViewModel.geocodedAddress.peek().Longitude,
                ) / 1000;
              hqDistances.push(v);
            });
            let _sortedhqDistances = hqDistances.sort(function (a, b) {
              return a.distance - b.distance;
            });

            for (let i = 0; i < _sortedhqDistances.length; i++) {
              //all of them with some conttrol of count
              let hq = _sortedhqDistances[i];
              //if (hq.distance < 100) {//only show LHQ's within 100km
              let x = hq.properties.POINT_X;
              let y = hq.properties.POINT_Y;

              let name = hq.properties.HQNAME;
              let code = hq.properties.UNIT_CODE;
              let details = `<div id='lhqPopUp' style="width:250px">\
                      <div id='lhqCode' style="width:50%;margin:auto;text-align:center;font-weight: bold;">${_.escape(name)} (${_.escape(code)})</div>\
                      <div id='lhqStatusHolder' style="width:50%;margin:auto;text-align:center;"><span id='lhqStatus'>-Loading-</span></div>\

                      <div id='lhqacredHolder' style="padding-top:10px;width:100%;margin:auto">\
                      <table id='lhqacred' style="width:100%;text-align: center;">\
                      <tr>\
                      <th style="text-align: center;width:100%">Available SRB Roles</th>\
                      </tr>\
                      </table>\
                      </div>\

                      <div id='lhqContactsHolder' style="padding-top:10px;width:100%;margin:auto">\
                      <table id='lhqContacts' style="width:100%;text-align: center; table-layout: fixed;">\
                      <tr>\
                      <td colspan="2" style="font-weight: bold">Contact Details</td>
                      </tr>\
                      <tr>\
                      <th style="text-align: center;width:50%">Name</th>\
                      <th style="text-align: center;width:50%">Detail</th>\
                      </tr>\
                      </table>\
                      </div>\
                      </div>`;

              let icon = lighthouseUrl + 'icons/ses_small.png';

              var lhqMarkerIcon = L.divIcon({
                className: 'custom-div-icon',
                html: `<div><img width="50%" src=${icon}></img></div>`,
                iconSize: [16, 16],
                iconAnchor: [8, 8],
              });

              let marker = L.marker([y, x], { icon: lhqMarkerIcon }).addTo(assetMap);

              marker.bindTooltip(details);
              //console.debug(`SES LHQ at [${x},${y}]: ${name}`);
              let contentLoaded = false;
              marker.on('tooltipopen', function () {
                if (!contentLoaded) {
                  contentLoaded = true;
                  let toolTip = $($.parseHTML(marker.getTooltip()._content));
                  fetchHqDetails(code, function (hqdeets) {
                    var c = 0;
                    $.each(hqdeets.contacts, function (k, v) {
                      if (v.ContactTypeId == 4 || v.ContactTypeId == 3) {
                        c++;
                        if (c % 2 || c == 0) {
                          //every other row
                          toolTip
                            .find('#lhqContacts')
                            .append(
                              '<tr><td style="word-wrap:break-word; white-space:normal;">' +
                              _.escape(v.Description.replace('Phone', '').replace('Number', '')) +
                              '</td><td>' +
                              _.escape(v.Detail) +
                              '</td></tr>',
                            );
                        } else {
                          toolTip
                            .find('#lhqContacts')
                            .append(
                              '<tr style="background-color:#e8e8e8"><td>' +
                              _.escape(v.Description.replace('Phone', '').replace('Number', '')) +
                              '</td><td>' +
                              _.escape(v.Detail) +
                              '</td></tr>',
                            );
                        }
                      }
                    });

                    if (hqdeets.acred.length > 0) {
                      //fill otherwise placeholder
                      $.each(hqdeets.acred, function (k, v) {
                        toolTip.find('#lhqacred').append('<tr><td>' + _.escape(v) + '</td></tr>');
                      });
                    } else {
                      toolTip.find('#lhqacred').append('<tr style="font-style: italic;"><td>None</td></tr>');
                    }
                    toolTip.find('#lhqStatus').text(hqdeets.HeadquartersStatus);
                    toolTip.find('#lhqJobCount').text(hqdeets.currentJobCount);
                    toolTip.find('#lhqTeamCount').text(hqdeets.currentTeamCount);
                    marker.setTooltipContent(toolTip.prop('outerHTML'));
                  });
                }
              });

              //}
            }
          }
        }
      }
    });

    let markerStyle = {};

    switch (masterViewModel.jobPriority.peek().Name) {
      case 'Priority':
        markerStyle = {
          shape: 'square',
          radius: 6,
          fillColor: '#FFA500',
          color: 'black',
          weight: 1.5,
          fillOpacity: 1,
          pane: 'jobMarker',
        };
        break;
      case 'Immediate':
        markerStyle = {
          shape: 'triangle-down',
          radius: 6,
          fillColor: '#4F92FF',
          color: 'black',
          weight: 1.5,
          fillOpacity: 1,
          pane: 'jobMarker',
        };
        break;
      case 'Rescue':
        markerStyle = {
          shape: 'diamond',
          radius: 6,
          fillColor: '#FF0000',
          color: 'black',
          weight: 1.5,
          fillOpacity: 0.9,
          pane: 'jobMarker',
        };
        break;
      default:
        markerStyle = {
          shape: 'circle',
          radius: 6,
          fillColor: '#66CC00',
          color: 'black',
          weight: 2,
          fillOpacity: 1,
          pane: 'jobMarker',
        };
    }

    let jobMarker = L.shapeMarker(
      [masterViewModel.geocodedAddress.peek().Latitude, masterViewModel.geocodedAddress.peek().Longitude],
      markerStyle,
    );
    mapMarkers.push(jobMarker.addTo(assetMap));

    fetchJobAssets().then(function (feed) {
      var response = feed.assets;
      noteMapSimulation(feed.simulation);
      if (response.length) {
        var assetDistances = [];
        var furthestDistance; //need a way to know the furthest marker
        var nearestDistance; //need a way to know the closest marker
        var allRoutersOnMap = {};
        var t0 = performance.now();
        var hiddenAssets = 0;

        response.forEach(function (v) {
          //If passed a filter then filter on the contents
          if (typeof teamFilter == 'undefined' || (typeof teamFilter != 'undefined' && teamFilter.includes(v.name))) {
            v.distance =
              vincenty.distVincenty(
                v.geometry.coordinates[1],
                v.geometry.coordinates[0],
                masterViewModel.geocodedAddress.peek().Latitude,
                masterViewModel.geocodedAddress.peek().Longitude,
              ) / 1000;
            v.bearing = getBearing(
              masterViewModel.geocodedAddress.peek().Latitude,
              masterViewModel.geocodedAddress.peek().Longitude,
              v.geometry.coordinates[1],
              v.geometry.coordinates[0],
            );
            assetDistances.push(v);
          } else {
            hiddenAssets = hiddenAssets + 1;
          }
        });
        assetDistances.sort(function (a, b) {
          return a.distance - b.distance;
        });
        if (assetDistances.length > 0) {
          let maxLength = resultsToDisplay; //how many results to display
          let used = 0;

          var steps = typeof teamFilter != 'undefined' ? teamFilter.length : maxLength;
          var colorScale = chroma.scale(['green', 'red']).mode('lch').colors(steps);

          assetDistances.forEach(function (v) {
            //safe way to loop with a limit
            let row;
            if (used < maxLength || typeof teamFilter != 'undefined') {
              if ((activeOnly && moment().diff(v.lastSeen, 'hours') < 1) || !activeOnly) {
                used++;
                furthestDistance = v;
                if (nearestDistance == null) {
                  nearestDistance = v;
                }

                let uniqueColor = colorScale[used - 1];
                let bgcolor;

                //use our unique color, unless its the first or last
                if (used == 1) {
                  bgcolor = 'green';
                  uniqueColor = bgcolor;
                } else if (used == maxLength) {
                  //doesnt work in filter mode
                  bgcolor = 'red';
                  uniqueColor = bgcolor;
                } else {
                  bgcolor = uniqueColor;
                }

                row = $(`
           <tr style="${moment().diff(v.lastSeen, 'days') > 1 ? 'font-style: italic;' : ''}  cursor: pointer;">
        <th scope="row"><div data-toggle="tooltip" data-placement="left" title="${_.escape(`${v.entity != "N/A" ? v.entity + "'s" : ''} ${v.capability} ${v.resourceType}`)}">${_.escape(v.name)}</div></th>
        <td><div id="locate" style="background:${uniqueColor}"></div></td>
        <td>${_.escape(v.entity)}</td>
        <td>${v.distance.toFixed(2)} km ${getCardinal(v.bearing)}</td>
        <td>${v.talkGroup != null ? _.escape(v.talkGroup) : 'Unknown'}</td>
        <td ${moment().diff(v.lastSeen, 'days') > 1 ? 'style=color:red' : ''}>${moment(v.lastSeen).fromNow()}</td>
        </tr>
           `);
                $('#nearest-asset-table tbody').append(row);
                row.find($('[data-toggle="tooltip"]')).tooltip();
                var situationVehicle = L.divIcon({
                  className: 'custom-div-icon',
                  html: `<div style='background-color:${bgcolor}; ${moment().diff(v.lastSeen, 'days') > 1 ? 'filter: contrast(0.3);' : ''
                    }' class='marker-pin'></div>
                <div class="assetMarker" style="position: absolute; margin: 24px 13px; line-height: 10px; text-align: center; color:white; font-size: 11px;">
                  <p>${v.markerLabel}</p>
                </div>`,
                  iconSize: [40, 56],
                  iconAnchor: [24, 56],
                });

                var marker = L.marker([v.geometry.coordinates[1], v.geometry.coordinates[0]], {
                  icon: situationVehicle,
                }).addTo(assetMap);
                var polyline = L.polyline(
                  [
                    [v.geometry.coordinates[1], v.geometry.coordinates[0]],
                    [masterViewModel.geocodedAddress.peek().Latitude, masterViewModel.geocodedAddress.peek().Longitude],
                  ],
                  { weight: 4, color: 'green', dashArray: '6' },
                );

                let srcLatRad = v.geometry.coordinates[1] * (Math.PI / 180);
                let dstLatRad = masterViewModel.geocodedAddress.peek().Latitude * (Math.PI / 180);
                let middleLatRad = Math.atan(
                  Math.sinh(
                    Math.log(
                      Math.sqrt(
                        (Math.tan(dstLatRad) + 1 / Math.cos(dstLatRad)) *
                        (Math.tan(srcLatRad) + 1 / Math.cos(srcLatRad)),
                      ),
                    ),
                  ),
                );
                let middleLat = middleLatRad * (180 / Math.PI);
                let middleLng = (v.geometry.coordinates[0] + masterViewModel.geocodedAddress.peek().Longitude) / 2;

                var distanceMarker = new L.circleMarker([middleLat, middleLng], { radius: 0.1 }); //opacity may be set to zero
                distanceMarker.bindTooltip(`${v.distance.toFixed(2)} km ${getCardinal(v.bearing)}`, {
                  permanent: true,
                  offset: [0, 0],
                });

                var distanceMarkerRoute = [];

                if (used != 1 && used != maxLength && used <= 10) {
                  //not the first, last or more than 10

                  // eslint-disable-next-line @typescript-eslint/no-unused-vars
                  var markerCircle = L.circle(
                    [masterViewModel.geocodedAddress.peek().Latitude, masterViewModel.geocodedAddress.peek().Longitude],
                    {
                      color: 'black',
                      weight: 0.5,
                      fill: false,
                      dashArray: '6',
                      radius: v.distance * 1000, //KM to M divided by 2 for radius
                    },
                  ).addTo(assetMap);
                }

                const router = new AmazonLocationRouter({
                  serviceUrl: "https://lambda.lighthouse-extension.com/lad_v2/route",
                  travelMode: "Car",
                  headers: { Authorization: "Bearer " + user.accessToken },
                });

                var routingControl = L.Routing.control({
                  router, // waypoints added at request time so they flush out custom routing
                  draggableWaypoints: true,
                  routeWhileDragging: false,
                  reverseWaypoints: false,
                  useZoomParameter: false,
                  fitSelectedRoutes: false,
                  showAlternatives: false,
                  createMarker: function (i, wp, n) {
                    if (i == n - 1 || i == 0) {
                  //dont draw first or last marker
                  return null;
                } else {
                  const marker = L.marker(wp.latLng, {
                    draggable: true,
                    icon: L.icon({
                      iconUrl: `${lighthouseUrl}icons/marker-icon.png`,
                      iconRetinaUrl: `${lighthouseUrl}icons/marker-icon-2x.png`,
                      shadowUrl: `${lighthouseUrl}icons/marker-shadow.png`,
                      iconSize: [25, 41],
                      iconAnchor: [12, 41],
                      popupAnchor: [1, -34],
                      tooltipAnchor: [16, -28],
                      shadowSize: [41, 41],
                    }),
                  });
                  return marker;
                }
              },
              lineOptions: {
                styles: [{ color: uniqueColor, opacity: 0.9, weight: 3 }],
                    //addWaypoints: false,
                  },
              //  altLineOptions: {
              //        styles: [
              //            {color: 'red', opacity: 1, weight: 3},
              //        ],
              //       addWaypoints: false,
              //    },
            });

          routingControl.on('routingerror', function (e) {
            $('#asset-map-loading').css('visibility', 'hidden');
            let before = $('#asset-route-warning').html();
            let error;
            if (e.error.response) {
              error = e.error.response.message;
            } else {
              error = 'Error talking to routing server... try again soon';
            }
            $('#asset-route-warning').html(`Error Routing<br>${_.escape(error)}`);

            setTimeout(function () {
              $('#asset-route-warning')
                .fadeOut(400, function () {
                  $(this).html(before);
                })
                .fadeIn();
            }, 4000);
          });

          routingControl.on('routesfound', function (e) {
            console.log(e);
            $('#asset-map-loading').fadeOut('fast', function () {
              //tidy up the css because we need table no none
              $('#asset-map-loading').css('visibility', 'hidden');
              $('#asset-map-loading').css('display', 'table');
            });
            distanceMarkerRoute.forEach(function (r) {
              r.remove(assetMap);
            });

            e.routes.forEach(function (r) {
              
              //regex out to make the path name, if theres no known road name then null out
              // and let the truthy in the template catch it
              let name = r.summary.routeLabel;
              

              allRoutersOnMap[v.properties.name] = r.coordinates;

              let middle = r.summary.midpoint;

              let distance = r.summary.totalDistance;
              let time = r.summary.totalTime;
              let timeHr = parseInt(moment.utc(time * 1000).format('HH'));
              let timeMin = parseInt(moment.utc(time * 1000).format('mm'));
              let timeText = '';
              if (timeHr == 0) {
                timeText = `${timeMin} min`;
              } else {
                timeText = `${timeHr} hr ${timeMin} min`;
              }
              let _distanceMarkerRoute = new L.circleMarker([middle.lat, middle.lng], { radius: 0.1 }).addTo(
                assetMap,
              ); //opacity may be set to zero
              _distanceMarkerRoute.bindTooltip(
                `<div style="text-align: center;"><strong style="color:${uniqueColor}">${_.escape(v.name)}${name ? ' ' : ''
                }${name ? _.escape(name) : ''}</strong><br><strong>${(distance / 1000).toFixed(
                  1,
                )} km - ${timeText}</strong></div>`,
                { permanent: true, offset: [0, 0] },
              );
              distanceMarkerRoute.push(_distanceMarkerRoute);
            });

            zoomToFitRoutes();
          });

          //hold the zindex so we can restore it after we bring to front
          var zindex = marker._zIndex;

          //calculate it if its first
          // if (used == 1) {
          //   marker.setZIndexOffset(9999)
          //   drawPathingAndUpdateRow()
          // }

          // hover over table rows

          $(row)
            .mouseenter(function () {
              polyline.addTo(assetMap);
              distanceMarker.addTo(assetMap);
              marker.setZIndexOffset(9999);
            })
            .mouseleave(function () {
              polyline.remove(assetMap);
              distanceMarker.remove(assetMap);
              //reset the  zindex  if the row isnt clicked
              if (!row.hasClass('nearest-asset-table-selected')) {
                marker.setZIndexOffset(zindex);
              }
            });

          $(row)
            .find('#locate')
            .on('click', function (e) {
              //fly to just this marker and the job
              e.stopPropagation();
              assetMap.setView([marker.getLatLng().lat, marker.getLatLng().lng], 15);
            });

          $(row).on('click', function () {
            //path this marker
            drawPathingAndUpdateRow();
            marker.setZIndexOffset(9999);
          });

          marker.on('click', function () {
            drawPathingAndUpdateRow();
            marker.setZIndexOffset(9999);
          });

          marker.on('mouseover', function () {
            polyline.addTo(assetMap);
            distanceMarker.addTo(assetMap);
          });

          marker.on('mouseout', function () {
            polyline.remove(assetMap);
            distanceMarker.remove(assetMap);

            marker.setZIndexOffset(zindex);
          });

          mapMarkers.push(marker);
        } else {
          hiddenAssets = hiddenAssets + 1;
        }
      } else if (used == maxLength) {
        hiddenAssets = hiddenAssets + 1; // count after maxLength
      }

      function zoomToFitRoutes() {
        // Zoom to fit all drawn paths
        var activePoints = [];
        for (var k in allRoutersOnMap) {
          if (Object.prototype.hasOwnProperty.call(allRoutersOnMap, k)) {
            allRoutersOnMap[k].map(function (c) {
              activePoints.push([c.lat, c.lng]);
            });
          }
        }
        if (activePoints.length) {
          let latlngBounds = L.latLngBounds(activePoints);
          assetMap.flyToBounds(latlngBounds, { padding: [40, 40] });
        }
      }

      function drawPathingAndUpdateRow() {
        if (!row.hasClass('nearest-asset-table-selected')) {
          $(row).addClass('nearest-asset-table-selected');
          $('#asset-map-loading').css('visibility', 'unset');
          //remove the crow flies and replace with true
          polyline.remove(assetMap);
          distanceMarker.remove(assetMap);

          //reset waypoints each time just incase someone has repathed
          routingControl.addTo(assetMap); // Ensure this is called only once
          routingControl
            .getPlan()
            .setWaypoints([
              L.latLng(v.geometry.coordinates[1], v.geometry.coordinates[0]),
              L.latLng(
                masterViewModel.geocodedAddress.peek().Latitude,
                masterViewModel.geocodedAddress.peek().Longitude,
              ),
            ]);
        } else {
          $(row).removeClass('nearest-asset-table-selected');

          delete allRoutersOnMap[v.properties.name];
          routingControl.remove(assetMap);
          distanceMarkerRoute.forEach(function (r) {
            r.remove(assetMap);
          });
          distanceMarkerRoute = [];
          marker.unbindTooltip();
          marker.setZIndexOffset(zindex);
          zoomToFitRoutes();
        }

        if ($('.nearest-asset-table-selected').length == 0) {
          $('#asset-route-warning').css('visibility', 'hidden');
        } else {
          $('#asset-route-warning').html(
            'Travel distance and time are estimates and should not be used for navigation or response times',
          );
          $('#asset-route-warning').css('visibility', 'unset');
        }
      }
    });
    if (hiddenAssets > 0) {
      $('#filter-warning').html(`Hiding ${hiddenAssets} inactive assets`);
      $('#filter-warning').css('visibility', 'unset');
    } else {
      $('#filter-warning').css('visibility', 'hidden');
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    var s2circle = L.circle(
      [masterViewModel.geocodedAddress.peek().Latitude, masterViewModel.geocodedAddress.peek().Longitude],
      {
        color: 'red',
        weight: 1,
        fillColor: '#f03',
        fillOpacity: 0.03,
        radius: furthestDistance.distance * 1000,
      },
    ).addTo(assetMap);

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    var s1circle = L.circle(
      [masterViewModel.geocodedAddress.peek().Latitude, masterViewModel.geocodedAddress.peek().Longitude],
      {
        color: 'green',
        weight: 1,
        fillColor: '#50C878',
        fillOpacity: 0.03,
        radius: nearestDistance.distance * 1000,
      },
    ).addTo(assetMap);

    let latlngs = mapMarkers.map((marker) => marker.getLatLng());

    let latlngBounds = L.latLngBounds(latlngs);

    let ne = latlngBounds.getNorthEast();
    let sw = latlngBounds.getSouthWest();
    let neSymetric = [
      ne.lat + (masterViewModel.geocodedAddress.peek().Latitude - ne.lat) * 2,
      ne.lng + (masterViewModel.geocodedAddress.peek().Longitude - ne.lng) * 2,
    ];
    let swSymetric = [
      sw.lat + (masterViewModel.geocodedAddress.peek().Latitude - sw.lat) * 2,
      sw.lng + (masterViewModel.geocodedAddress.peek().Longitude - sw.lng) * 2,
    ];
    latlngBounds.extend(L.latLngBounds(swSymetric, neSymetric));

    assetMap.fitBounds(latlngBounds, { padding: [10, 10] });
    // assetMap.setView([masterViewModel.geocodedAddress.peek().Latitude, masterViewModel.geocodedAddress.peek().Longitude], 13);

    //$('#nearest-asset-text').text($('#nearest-asset-text').text().slice(0,-2)) //trim the comma space from the very end
  } else {
    let row = $(`
        <tr>
          <td colspan="5"><i>No assets found</i></td>
        </tr>
        `);
    $('#nearest-asset-table tbody').append(row);
  }
  var t1 = performance.now();
  console.log('Call to calculate distances from assets took ' + (t1 - t0) + ' milliseconds.');
  cb();
}
    }).catch(function (error) {
  $('#map-errors').text(assetMapErrorText(error));
  $('#map-errors').css('visibility', 'unset');
  if (error && typeof error === 'object' && 'lighthouseSimulation' in error) {
    trackMapSimulation(error.lighthouseSimulation);
  }
});
  }
}

//the asset location buttons

function assetLocationMapOff() {
  clearInterval(assetMapRenderTimer);
  $('#nearest-asset-box').hide();
  $('#nearest-asset-table tbody').empty();
  $('#nearest-asset-geoerror').hide();
  $('#asset-route-warning').css('visibility', 'hidden');
  assetMapSimulation = undefined;
  $('#asset-simulated-note').hide().empty();

  if (assetMap && assetMap.remove) {
    assetMap.off();
    assetMap.remove();
    assetMap = null;
  }
}

$('#assetLocationButtonRefresh').click(function () {
  if ($('#assetLocationButtonAll').hasClass('btn-active')) {
    assetLocationMapOff();
    assetLocationButtonAll();
  }

  if ($('#assetLocationButtonActiveOnly').hasClass('btn-active')) {
    assetLocationMapOff();
    assetLocationButtonActiveOnly();
  }

  if ($('#assetLocationButtonFiltered').hasClass('btn-active')) {
    assetLocationMapOff();
    assetLocationButtonFiltered(true);
  }
});

$('#assetLocationButtonFiltered').click(function () {
  assetLocationButtonFiltered();
});

$('#assetLocationButtonOff').click(function () {
  localStorage.setItem('LighthouseJobViewAssetLocationButton', 'off');

  $('#assetLocationButtonFiltered').removeClass('btn-active');
  $('#assetLocationButtonFiltered').addClass('btn-inactive');

  $('#assetLocationButtonActiveOnly').removeClass('btn-active');
  $('#assetLocationButtonActiveOnly').addClass('btn-inactive');

  $('#assetLocationButtonAll').removeClass('btn-active');
  $('#assetLocationButtonAll').addClass('btn-inactive');

  $('#assetLocationButtonOff').addClass('btn-active');
  $('#assetLocationButtonOff').removeClass('btn-inactive');
  $('#map-errors').css('visibility', 'hidden');
  assetLocationMapOff();
});

$('#assetLocationButtonAll').click(function () {
  $('#map-errors').css('visibility', 'hidden');
  assetLocationButtonAll();
});

function assetLocationButtonAll() {
  //swap from action only to all
  if ($('#assetLocationButtonActiveOnly').hasClass('btn-active')) {
    $('#assetLocationButtonActiveOnly').removeClass('btn-active');
    $('#assetLocationButtonActiveOnly').addClass('btn-inactive');
    $('#map-errors').css('visibility', 'hidden');
    assetLocationMapOff();
  }

  //swap from filter only to all
  if ($('#assetLocationButtonFiltered').hasClass('btn-active')) {
    $('#assetLocationButtonFiltered').removeClass('btn-active');
    $('#assetLocationButtonFiltered').addClass('btn-inactive');
    $('#map-errors').css('visibility', 'hidden');
    assetLocationMapOff();
  }

  //check we dont already have a map (only a real map has trhe remove function)
  if (!assetMap) {
    localStorage.setItem('LighthouseJobViewAssetLocationButton', 'all');

    $('#assetLocationButtonOff').removeClass('btn-active');
    $('#assetLocationButtonOff').addClass('btn-inactive');

    $('#assetLocationButtonAll').addClass('btn-active');
    $('#assetLocationButtonAll').removeClass('btn-inactive');

    var spinner = $(<i style="margin-left:5px" class="fa fa-refresh fa-spin fa-1x fa-fw"></i>);

    spinner.appendTo('#assetLocationButtonAll');

    renderNearestAssets({
      resultsToDisplay: 5,
      cb: function () {
        spinner.hide();
        $('#asset-route-warning').html(`Showing nearest 5 assets`);
        $('#asset-route-warning').css('visibility', 'unset');
      },
    });
  }
}

$('#assetLocationButtonActiveOnly').click(function () {
  assetLocationButtonActiveOnly();
});

function assetLocationButtonActiveOnly() {
  if ($('#assetLocationButtonAll').hasClass('btn-active')) {
    $('#assetLocationButtonAll').removeClass('btn-active');
    $('#assetLocationButtonAll').addClass('btn-inactive');
    assetLocationMapOff();
  }

  if ($('#assetLocationButtonFiltered').hasClass('btn-active')) {
    $('#assetLocationButtonFiltered').removeClass('btn-active');
    $('#assetLocationButtonFiltered').addClass('btn-inactive');
    assetLocationMapOff();
  }

  if (!assetMap) {
    localStorage.setItem('LighthouseJobViewAssetLocationButton', 'active');

    $('#assetLocationButtonOff').removeClass('btn-active');
    $('#assetLocationButtonOff').addClass('btn-inactive');

    $('#assetLocationButtonActiveOnly').addClass('btn-active');
    $('#assetLocationButtonActiveOnly').removeClass('btn-inactive');

    var spinner = $(<i style="margin-left:5px" class="fa fa-refresh fa-spin fa-1x fa-fw"></i>);

    spinner.appendTo('#assetLocationButtonActiveOnly');

    renderNearestAssets({
      activeOnly: true,
      resultsToDisplay: 5,
      cb: function () {
        spinner.hide();
        $('#asset-route-warning').css('visibility', 'unset');
        $('#asset-route-warning').html(`Showing nearest 5 assets that have updated within the last 1 hour`);
      },
    });
  }
}

function assetLocationButtonFiltered(bypassUI) {
  if ($('#assetLocationButtonAll').hasClass('btn-active')) {
    $('#assetLocationButtonAll').removeClass('btn-active');
    $('#assetLocationButtonAll').addClass('btn-inactive');
    assetLocationMapOff();
  }

  if ($('#assetLocationButtonActiveOnly').hasClass('btn-active')) {
    $('#assetLocationButtonActiveOnly').removeClass('btn-active');
    $('#assetLocationButtonActiveOnly').addClass('btn-inactive');
    assetLocationMapOff();
  }

  if ($('#assetLocationButtonOff').hasClass('btn-active')) {
    $('#assetLocationButtonOff').removeClass('btn-active');
    $('#assetLocationButtonOff').addClass('btn-inactive');
  }

  if (!bypassUI) {
    //reset search boxes
    $('#assetListAllQuickSearch').val('');
    $('#assetListSelectedQuickSearch').val('');

    $('#teamFilterListAddSelected')
      .unbind()
      .click(function () {
        $('#assetFilterListAll')
          .val()
          .forEach(function (s) {
            let option = $(`<option value="${_.escape(s)}">${_.escape(s)}</option>`);

            //click handler for unselecting
            option.dblclick(function (x) {
              if (x.target.value.toUpperCase().indexOf($('#assetListAllQuickSearch')[0].value.toUpperCase()) != -1) {
                $('#assetFilterListAll').find(`option[value|="${x.target.value}"]`).show();
              }
              $(x.target).remove();
            });
            $('#assetFilterListSelected').append(option);

            $('#assetFilterListAll').find(`option[value|="${s}"]`).hide();
          });
      });

    $('#teamFilterListRemoveSelected')
      .unbind()
      .click(function () {
        $('#assetFilterListSelected')
          .val()
          .forEach(function (s) {
            if (s.toUpperCase().indexOf($('#assetListAllQuickSearch')[0].value.toUpperCase()) != -1) {
              $('#assetFilterListAll').find(`option[value|="${s}"]`).show();
            }
            $('#assetFilterListSelected').find(`option[value|="${s}"]`).remove();
          });
      });

    $('#LHAssetFilterModal').on('hidden.bs.modal', function () {
      // put your default event here

      assetLocationMapOff();
      $('#assetLocationButtonFiltered').addClass('btn-active');
      $('#assetLocationButtonFiltered').removeClass('btn-inactive');
      localStorage.setItem('LighthouseJobViewAssetLocationButton', 'filter');

      let selectedAssets = [];
      $('#assetFilterListSelected')
        .children()
        .each(function (_r) {
          selectedAssets.push($(this)[0].value);
        });

      localStorage.setItem('LighthouseJobViewAssetFilter', JSON.stringify(selectedAssets));
      $('#assetLocationButtonFiltered').addClass('btn-active');
      $('#assetLocationButtonFiltered').removeClass('btn-inactive');

      var spinner = $(<i style="margin-left:5px" class="fa fa-refresh fa-spin fa-1x fa-fw"></i>);

      spinner.appendTo('#assetLocationButtonFiltered');
      renderNearestAssets({
        teamFilter: selectedAssets,
        activeOnly: false,
        cb: function () {
          spinner.hide();
          $('#asset-route-warning').html(`Showing filtered list of assets`);
          $('#asset-route-warning').css('visibility', 'unset');
        },
      });

      $('#LHAssetFilterModal').modal('hide');
      $('#LHAssetFilterModal').unbind();
    });

    $('#assetListAllQuickSearch').keyup = null;

    $('#assetListAllQuickSearch').keyup(function (e) {
      $.each($('#assetFilterListAll').find('option'), function (k, v) {
        if ($(v)[0].value.toUpperCase().indexOf(e.target.value.toUpperCase()) == -1) {
          $(v).hide();
        } else {
          if (!$('#assetFilterListSelected').find(`option[value|="${$(v)[0].value}"]`).length) {
            //stupid always truthy find function
            $(v).show();
          }
        }
      });
    });

    $('#assetListSelectedQuickSearch').keyup(function (e) {
      $.each($('#assetFilterListSelected').find('option'), function (k, v) {
        if ($(v)[0].value.toUpperCase().indexOf(e.target.value.toUpperCase()) == -1) {
          $(v).hide();
        } else {
          $(v).show();
        }
      });
    });

    $('#assetFilterListSelected').empty();
    let loadIn = JSON.parse(localStorage.getItem('LighthouseJobViewAssetFilter')) || [];
    loadIn.forEach(function (i) {
      $('#assetFilterListSelected').append(`<option value="${_.escape(i)}">${_.escape(i)}</option>`);
    });

    $('#assetFilterListAll').empty();

    $('#asset-map-filter-loading').css('visibility', 'unset');

    fetchJobAssets().then(function (feed) {
      var res = feed.assets;
      if (res.length) {
        let sorted = [];

        res.forEach(function (i) {
          sorted.push(i.name);
        });

        sorted.sort();

        sorted.forEach(function (v) {
          $('#assetFilterListAll').append(
            `<option ${$('#assetFilterListSelected').find(`option[value|="${v}"]`).toArray().length
              ? "style='display:none' "
              : ''
            }value="${_.escape(v)}">${_.escape(v)}</option>`,
          );
        });

        $('#asset-map-filter-loading').css('visibility', 'hidden');

        $('#assetFilterListAll option')
          .unbind()
          .dblclick(function (x) {
            let option = $(`<option value="${_.escape(x.target.value)}">${_.escape(x.target.value)}</option>`);
            //click handler for unselecting
            option.dblclick(function (x) {
              if (x.target.value.toUpperCase().indexOf($('#assetListAllQuickSearch')[0].value.toUpperCase()) != -1) {
                $('#assetFilterListAll').find(`option[value|="${x.target.value}"]`).show();
              }
              $(x.target).remove();
            });

            $(x.target).hide();
            $('#assetFilterListSelected').append(option);
          });

        $('#assetFilterListSelected option')
          .unbind()
          .dblclick(function (x) {
            if (x.target.value.toUpperCase().indexOf($('#assetListAllQuickSearch')[0].value.toUpperCase()) != -1) {
              $('#assetFilterListAll').find(`option[value|="${x.target.value}"]`).show();
            }
            $(x.target).remove();
          });

        // response.responseJSON.forEach(function(v){
        //     $("#assetFilterListSelected").append(`<option value=${v.properties.name}>${v.properties.name}</option>`);
        // })
      }
    }).catch(function (error) {
      alert(`Lighthouse error - ${error}`)
    });

    //render and fill moal
    $('#LHAssetFilterModal').modal();

    localStorage.setItem('LighthouseJobViewAssetLocationButton', 'filter');
  } else {
    //skip all the UI and just load and go

    $('#assetLocationButtonFiltered').addClass('btn-active');
    $('#assetLocationButtonFiltered').removeClass('btn-inactive');

    var spinner = $(<i style="margin-left:5px" class="fa fa-refresh fa-spin fa-1x fa-fw"></i>);

    spinner.appendTo('#assetLocationButtonFiltered');

    renderNearestAssets({
      teamFilter: JSON.parse(localStorage.getItem('LighthouseJobViewAssetFilter')) || [],
      activeOnly: false,
      cb: function () {
        spinner.hide();
        $('#asset-route-warning').html(`Showing filtered list of assets`);
        $('#asset-route-warning').css('visibility', 'unset');
      },
    });
  }
}

//the quicktask button
$(quickTask)
  .find('button')
  .click(function () {
    if ($(quickTask).hasClass('open') == false) {
      InstantTaskButton();
    }
  });

//the quicksector button
$(quickSector)
  .find('button')
  .click(function () {
    if ($(quickSector).hasClass('open') == false) {
      InstantSectorButton();
    }
  });

//the quickcategory button
$(quickCategory)
  .find('button')
  .click(function () {
    if ($(quickCategory).hasClass('open') == false) {
      InstantCategoryButton();
    }
  });

//add the radio log modal
$('body').append(instantRadiologModal);

// The Received field is Beacon's own date picker, as on its incident form.
// Bound on first open, not in the markup: Beacon may still be binding the page
// when the modal is added, and doesn't know about our observable.
let instantRadioLogReceived = null;

function resetInstantRadioLogReceived() {
  if (!instantRadioLogReceived) {
    const input = $('#instantRadioLogReceived')[0];
    instantRadioLogReceived = ko.observable();
    input.setAttribute('data-bind', 'datetimepicker: received');
    ko.applyBindings({ received: instantRadioLogReceived }, input);
  }
  instantRadioLogReceived(moment());
  showInstantRadioLogTimeError('');
}

function showInstantRadioLogTimeError(message) {
  $('#instantRadioLogReceivedForm').toggleClass('has-error', !!message);
  $('#instantRadioLogReceivedError').text(message);
}

//the quick radio log button
$(quickMessage)
  .find('button')
  .click(function () {
    let url = `/Messages/Create?jobId=${jobId}`;
    window.open(url, '_blank');
  });

//the quick message button
$(quickRadioLog)
  .find('button')
  .click(function () {
    if (masterViewModel.teamsViewModel.taskedTeams.peek().length == 1 && $('#instantRadioLogCallSign').val() == '') {
      $('#instantRadioLogCallSign').val(masterViewModel.teamsViewModel.taskedTeams.peek()[0].Team.Callsign);
    }

    resetInstantRadioLogReceived();
    $('#instantradiologModal').modal();
  });

// submit radio log on enter press in message body
$('#instantRadioLogText').keydown(function (event) {
  if (event.keyCode == 13 && !$('#submitInstantRadioLogButton').prop('disabled') && shiftKeyHeld == false) {
    processSubmitInstantRadioLog();
    return false;
  }
});

// keybindings on the photo carousel
$('#imageCarouselModal').keydown(function (event) {
  var nextButton = $('#imageCarouselModal button.next-button').first()
  var prevButton = $('#imageCarouselModal button.prev-button').first()
  // right arrow
  if (event.keyCode == 39) {
    nextButton.trigger('click')
  }
  // left arrow
  if (event.keyCode == 37) {
    prevButton.trigger('click')
  }
});

//submit radio log on submit button press
$(instantRadiologModal)
  .find('#submitInstantRadioLogButton')
  .click(function () {
    processSubmitInstantRadioLog();
  });

//handle both the above submits
function processSubmitInstantRadioLog() {
  if ($('#instantRadioLogText').val() == '') {
    $('#instantRadioLogTextForm').addClass('has-error');
  } else {
    const { timeLogged, error } = radioLogTime($('#instantRadioLogReceived').val());
    showInstantRadioLogTimeError(error || '');
    if (error) return;
    $('#submitInstantRadioLogButton').prop('disabled', true)
    $('#instantRadioLogText').prop('disabled', true)
    submitInstantRadioLog($('#instantRadioLogCallSign').val(), $('#instantRadioLogText').val(), timeLogged, function (result) {
      if (result) {
        $('#submitInstantRadioLogButton').prop('disabled', false)
        $('#instantRadioLogText').prop('disabled', false)
        $('#instantradiologModal').modal('hide');
        $('#instantRadioLogTextForm').removeClass('has-error'); //just incase
        $('#instantRadioLogText').val('');
      } else {
        $('#submitInstantRadioLogButton').prop('disabled', false)
        $('#instantRadioLogText').prop('disabled', false)
        alert('Error submitting log entry');
      }
    });
  }
}

whenJobIsReady(function () {
  if (masterViewModel.canTask.peek() == true) {
    //this role covers sectors and category as well
    $('#lighthouse_actions_content').append(quickTask, quickSector, quickCategory);
  }

  $('#lighthouse_actions_content').append(quickRadioLog);

  if (user.isInRole(Enum.Role.SendMessage.Id)) {
    $('#lighthouse_actions_content').append(quickMessage);
  }

  document.title = '#' + jobId;

  if (masterViewModel.jobType.peek().ParentId == 5) {
    $('#nearest-rescue-lhq-group').show();
    let searchButton = (
      <a type="button" class="btn btn-default btn-sm">
        Calculate
      </a>
    );
    $(searchButton).click(function (e) {
      var spinner = $(<i style="margin-left:5px" class="fa fa-refresh fa-spin fa-1x fa-fw"></i>);

      spinner.appendTo(searchButton);
      e.preventDefault();
      fetchAccreditations(function (res) {
        window.postMessage(
          {
            type: 'FROM_PAGE_LHQ_RESCUE_DISTANCE',
            jType: masterViewModel.jobType.peek() ? masterViewModel.jobType.peek().Name : null,
            report: res,
            lat: masterViewModel.latitude.peek(),
            lng: masterViewModel.longitude.peek(),
          },
          '*',
        );
      });
    });

    if (masterViewModel.latitude.peek() == null && masterViewModel.longitude.peek() == null) {
      $(searchButton).prop('disabled', true);
      $(searchButton).addClass('disabled');
    }

    $('#nearest-rescue-lhq-text').append(searchButton);
  }
});

whenLighthouseIsReady(function () {
  whenTeamsAreReady(function () {



    //handle getting passed a tasking ID and opening the Complete Team Moadal
    var query = window.location.search.substring(1);
    var qs = parse_query_string(query);

    $.each(qs, function (key, value) {
      switch (key) {
        case 'lhquickComplete':
          masterViewModel.teamsViewModel.taskedTeams().forEach(function (task) {
            console.log('Checking task ' + task.Id + ' against ' + value);
            if (task.Id == value) {
              masterViewModel.completeTeam(task);
            }
          });
          break;
      }
    })


    lighthouseTasking();

    //Bold the team action taken
    $('#content div.col-md-5 div[data-bind="text: ActionTaken"]').css('font-weight', 'bold');

    //checkbox for hide completed tasking
    $('#content div.col-md-5 div[data-bind="visible: teamsLoaded()"] div.widget-header').append(renderCheckBox());

    if (masterViewModel.sector.peek() !== null) {
      console.log('sector filter enabled');
      $('#lighthouse_actions div.widget-header').append(renderSectorFilterCheckBox());

      $('#lighthouseSectorFilterEnabled').click(function () {
        // Toggle Value
        var lh_SectorFilterEnabled = !(
          localStorage.getItem('LighthouseSectorFilterEnabled') == 'true' ||
          localStorage.getItem('LighthouseSectorFilterEnabled') == null
        );
        // Save Value
        localStorage.setItem('LighthouseSectorFilterEnabled', lh_SectorFilterEnabled);
        sectorfilter_switch();
      });
      sectorfilter_switch();
    }

    $('#lighthouseEnabled').click(function () {
      // Toggle Value
      var lh_hideComplete = !(
        localStorage.getItem('LighthouseHideCompletedEnabled') == 'true' ||
        localStorage.getItem('LighthouseHideCompletedEnabled') == null
      );
      // Save Value
      localStorage.setItem('LighthouseHideCompletedEnabled', lh_hideComplete);
      // Trigger Display Change
      jobView_teamsTasked_completedHiddenSwitch();
    });

    jobView_teamsTasked_itemsPrepare();
  });
});


function sectorfilter_switch() {
  // Set flag
  var lh_SectorFilterEnabled = localStorage.getItem('LighthouseSectorFilterEnabled') == 'false';
  // Toggle class for checkbox
  $('#lighthouseSectorFilterEnabled')
    .toggleClass('fa-check-square-o', lh_SectorFilterEnabled)
    .toggleClass('fa-square-o', !lh_SectorFilterEnabled);
}

/**
 * Job View - Tasked Teams - Loop through tasked teams and add CSS class related to Status
 */
function jobView_teamsTasked_itemsPrepare() {
  // Loop through all Tasked Teams
  $('div.widget > div.widget-content > div[data-bind$="taskedTeams"] > div').each(function (k, v) {
    var $t = $(v);
    var lastUpdate = $('span[data-bind^="text: CurrentStatus"]', $t).text();
    var b = false;
    b = /^(.+)\s+\(Logged:\s+([^)]+)\)/.exec(lastUpdate);
    // Strip Old Classes
    $t.attr('class', $t.attr('class').replace(/\bteamStatus_\S+\b/, ' '));
    // Add new Class for Team Status
    if (b) {
      $t.addClass('teamStatus_' + b[1].replace(/\s+/, '-').toLowerCase());
    } else {
      console.log('Unable to parse ' + lastUpdate, b);
    }
  });
  jobView_teamsTasked_completedHiddenSwitch();
}

/**
 * Job View - Show/Hide Teams based on whether Team Status is Completed an Option is On/Off
 */
function jobView_teamsTasked_completedHiddenSwitch() {
  // Set flag
  var hideComplete = localStorage.getItem('LighthouseHideCompletedEnabled') == 'false';
  // Toggle Visibility of Tasked Teams
  // Non-Completed Crews
  $(
    'div.widget > div.widget-content > div[data-bind$="taskedTeams"] > div:not(.teamStatus_complete) > div.row:not(:first-child)',
  ).show();
  // Completed Crews
  $(
    'div.widget > div.widget-content > div[data-bind$="taskedTeams"] > div.teamStatus_complete > div.row:not(:first-child)',
  ).toggle(!hideComplete);
  // Toggle class for checkbox
  $('#lighthouseEnabled').toggleClass('fa-check-square-o', hideComplete).toggleClass('fa-square-o', !hideComplete);
}

/**
 * Job View - Toggle Visibility of Job
 */
function jobView_teamsTasked_showHiddenItem(e) {
  // Tasked Team Clicked On
  var $t = $(e.currentTarget);
  // Only Toggle Content if the Clicked Team is Complete
  if ($t.hasClass('teamStatus_complete')) $t.children('div.row:gt(0)').stop(true).slideToggle();
}

/**
 * Subscribe to Tasked Team List - Reprocess list on change
 */
masterViewModel.teamsViewModel.taskedTeams.subscribe(jobView_teamsTasked_itemsPrepare);

/**
 * Attach Function to toggle Team Visibility on Click
 */
$(document).on(
  'click',
  'div.widget > div.widget-content > div[data-bind$="taskedTeams"] > div',
  jobView_teamsTasked_showHiddenItem,
);

function lighthouseTimelineTPlusWatchers() {
  //Timeline////
  let $targetTimeline = $(`div[data-bind="foreach: jobHistory"]`);

  const observerTimeline = new MutationObserver(onTimelineChange);
  observerTimeline.observe($targetTimeline[0].parentNode, {
    childList: true,
    subtree: true,
  });

  function onTimelineChange() {
    whenJobIsReady(function () {
      $(
        'div[data-bind="foreach: jobHistory"] small[data-bind="text: moment(TimeStamp).format(utility.dtFormat)"]',
      ).each(function (_r) {
        // weird race condition where they already have the attrib
        if ($(this).attr('lhTPlus') === undefined || $(this).attr('lhTPlus') === false) {
          let res = $(this).text();
          let tPlusText = returnTTime(res);
          $(this).attr('lhTPlus', tPlusText);
          $(this).text($(this).text().replace(res, `${res} (${tPlusText})`));
        }
      });
    });
  }

  //call on first load
  onTimelineChange();
}

function returnTTime(messageDate) {
  let jobCreatedMoment = moment(masterViewModel.jobReceived());
  let end = moment(messageDate, 'DD/MM/YYYY HH:mm');
  jobCreatedMoment.seconds(0); //zero the seconds because the log doesnt show seconds
  //work out if its T+ or T-
  let whichFirst = jobCreatedMoment.isBefore(end);
  let tPlus = moment.duration(end.diff(jobCreatedMoment));
  let hrs = whichFirst ? tPlus.hours() : tPlus.hours() * -1,
    mins = whichFirst ? tPlus.minutes() : tPlus.minutes() * -1,
    secs = whichFirst ? tPlus.seconds() : tPlus.seconds() * -1,
    symbol = whichFirst ? '+' : '-';
  let tPlusText = `T${symbol}${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return tPlusText;
}

function lighthouseDictionary() {

  var $targetElements = $('.job-details-page div[data-bind="foreach: Text"] div[data-bind="text: $data"]');

  var ICEMS_Dictionary = {
    AA: 'As Above',
    ACK: 'Acknowledge',
    ASNSW: 'NSW Ambulance',
    ATTD: 'Attend',
    B4: 'Before',
    BET: 'Between',
    BTW: 'Between OR By the Way',
    'C[4F]W': 'Concern for Welfare',
    CNCLD: 'Cancelled',
    CNR: 'Corner',
    DEC: 'Deceased',
    ETA: 'Estimated Time of Arrival',
    ETC: 'Estimated Time of Completion',
    FRNSW: 'NSW Fire &amp; Rescue',
    FB: 'Fire Brigade',
    LOC: 'Location',
    LS: 'Last Seen',
    MP: 'Missing Person(s)',
    NESB: 'Non-English Speaking Background',
    NFA: 'No Further Action',
    NPI: 'No Person(s) Injured',
    NPT: 'No Person(s) Trapped',
    NFI: 'No Further Information',
    'NN[2T]A': 'No Need to Attend',
    NSWPF: 'NSW Police Force',
    POL: 'Police',
    NVS: 'No Vehicle(s) Sighted',
    OPP: 'Opposite',
    OTW: 'On the Way',
    'P[2T]P': 'Pole to Pole (Powerlines)',
    'P[2T]H': 'Pole to House (Powerlines)',
    '(\\d+)?PAX': 'Passenger',
    PBY: "Passer By",
    'POIS?': 'Person(s) Of Interest',
    RCO: "Police Radio Rescue Coordinator",
    REQ: "Require",
    'VEHS?': 'Vehicle(s)',
    'VOIS?': "Vehicle(s) Of Interest",
    TMC: 'Transport Management Center',
    NSWTMC: 'NSW Transport Management Center',
    KLO4: 'Keep a Look Out For',
    'INFTS?': 'Informant/Caller(s)',
    '(\\d+)?POBS?': 'Person(s) On Board',
    POSS: 'Possible',
    'PTS?': 'Patient(s)',
    'VICT?': 'Victim(s)',
    YR: 'Years Old',
    YO: 'Years Old',
    YOM: 'Year Old Male',
    YOF: 'Year Old Female',
    THX: 'Thanks',
  };

  $targetElements.each(function (_v) {
    var $t = $(this);
    var contentOrig = $t.html();
    var contentRepl = contentOrig;
    // '<br>' to HTML LineBreaks
    contentRepl = contentRepl.replace(/&lt;br(?:\s*\/)?&gt;/g, '<br />');
    // '\n' to HTML LineBreaks
    contentRepl = contentRepl.replace(/\s*\\n/, '<br />');
    // ICEMS Dictionary
    _.each(ICEMS_Dictionary, function (clearText, abbrText) {
      contentRepl = contentRepl.replace(
        new RegExp('\\b(' + abbrText + ')\\b', 'gi'),
        '<abbr title="' + clearText + '">$1</abbr>',
      );
    });
    if (contentRepl != contentOrig) {
      $t.html(contentRepl).addClass('lighthouseDictionary-modified');
    } else {
      $t.addClass('lighthouseDictionary-nomodifications');
    }
  });
}

if (document.getElementById('FinaliseQuickTextBox')) {
  document.getElementById('FinaliseQuickTextBox').onchange = function () {
    masterViewModel.finalisationText(this.value);
  };
}

if (document.getElementById('CompleteQuickTextBox')) {
  document.getElementById('CompleteQuickTextBox').onchange = function () {
    masterViewModel.finalisationText(this.value);
  };
}

masterViewModel.completeTeamViewModel.primaryActivity.subscribe(function (newValue) {
  if (typeof newValue !== 'undefined') {
    if (newValue !== null) {
      let quickText, i, opt;
      switch (newValue.Name) {
        case 'Storm':
          removeOptions(document.getElementById('CompleteTeamQuickTextBox'));
          quickText = [
            '',
            'No damage to property, scene safe. Resident to arrange for clean up.',
            'Tree removed and scene made safe.',
            'Roof repaired and scene made safe.',
            'Damage repaired and scene made safe.',
            'Job was referred to contractors who have completed the task.',
            'Council have removed the tree from the road, scene made safe.',
            'Branch/tree sectioned; resident/owner to organize removal',
          ];
          document.getElementById('CompleteTeamQuickTextBox').removed;
          for (i = 0; i < quickText.length; i++) {
            opt = document.createElement('option');
            opt.text = quickText[i];
            opt.value = quickText[i];
            document.getElementById('CompleteTeamQuickTextBox').add(opt);
          }
          break;
        case 'Search':
          removeOptions(document.getElementById('CompleteTeamQuickTextBox'));
          quickText = [
            '',
            'All teams complete on search, person found safe and well.',
            'All teams complete on search, nothing found.',
          ];
          for (i = 0; i < quickText.length; i++) {
            opt = document.createElement('option');
            opt.text = quickText[i];
            opt.value = quickText[i];
            document.getElementById('CompleteTeamQuickTextBox').add(opt);
          }
          break;
      }
    }
  }
});

function InstantCategoryButton() {
  $(quickCategory).find('ul').empty();
  var loading = (
    <li>
      <a href="#" style="text-align: center;">
        <i class="fa fa-refresh fa-spin fa-2x fa-fw"></i>
      </a>
    </li>
  );
  $(quickCategory).find('ul').append(loading);

  //fetch the job so the current category is fresh and not stale on page.
  $.ajax({
    type: 'GET',
    url: urls.Base + '/Api/v1/Jobs/' + jobId + '?viewModelType=2',
    beforeSend: function (n) {
      n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
    },
    cache: false,
    dataType: 'json',
    data: { LighthouseFunction: 'InstantCategoryButton', userId: user.Id },
    complete: function (response, textStatus) {
      //still show the list if the fetch fails, just without the current one marked
      var currentCategory = null;
      if (textStatus == 'success' && response.responseJSON) {
        currentCategory = response.responseJSON.TaskingCategory;
      }
      BuildCategoryList(currentCategory);
    },
  });

  function BuildCategoryList(currentCategory) {
    $(quickCategory).find('ul').empty();
    var categories = ['NA', '1', '2', '3', '4', '5'];
    let finalli = [];

    categories.forEach(function (entry) {
      let item;
      if (CategoryId(entry) !== currentCategory) {
        item = (
          <li>
            <a style="text-align:left" href="#">
              {entry}
            </a>
          </li>
        );
      } else {
        //if it is the current category, make it bold.
        item = (
          <li>
            <a style="text-align:left" href="#">
              <b>{entry}</b>
            </a>
          </li>
        );
      }
      //click handler
      $(item).click(function (e) {
        SetCategory(entry);
        e.preventDefault();
      });
      finalli.push(item);
    });
    $(quickCategory).find('ul').append(finalli);
  }

  function CategoryId(entry) {
    return entry == 'NA' ? 0 : parseInt(entry);
  }

  function SetCategory(id) {
    if (id == 'NA') {
      id = 0;
    } else {
      id = parseInt(id);
    }
    $.ajax({
      type: 'POST',
      url: urls.Base + '/Api/v1/Jobs/BulkCategorise',
      beforeSend: function (n) {
        n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
      },
      data: {
        Id: id,
        Ids: [jobId],
        LighthouseFunction: 'SetCategory',
        userId: user.Id,
      },
      cache: false,
      dataType: 'json',
      complete: function (response, _textStatus) {
        if (response.status == 204) {
          masterViewModel.JobManager.GetHistory(jobId, function (t) {
            masterViewModel.jobHistory(t);
          }); //load job history
          masterViewModel.JobManager.GetJobById(jobId, Enum.JobViewModelType.Full.Id, function (t) {
            masterViewModel.jobStatus(t.JobStatusType);
          }); //update status
        }
      },
    });
  }
}

function InstantSectorButton() {
  $(quickSector).find('ul').empty();
  var loading = (
    <li>
      <a href="#" style="text-align: center;">
        <i class="fa fa-refresh fa-spin fa-2x fa-fw"></i>
      </a>
    </li>
  );
  $(quickSector).find('ul').append(loading);

  //fetch the job and check its tasking status to ensure the data is fresh and not stale on page.
  $.ajax({
    type: 'GET',
    url:
      urls.Base +
      '/Api/v1/Sectors/Search?entityIds[]=' +
      user.currentHqId +
      '&statusIds=1&viewModelType=2&pageSize=100&pageIndex=1',
    beforeSend: function (n) {
      n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
    },
    cache: false,
    dataType: 'json',
    data: { LighthouseFunction: 'InstantSectorButton', userId: user.Id },
    complete: function (response, textStatus) {
      if (textStatus == 'success') {
        if (response.responseJSON.Results.length) {
          $(quickSector).find('ul').empty();

          var data = response.responseJSON;

          let finalli = [];
          data.Results.forEach(function (entry) {
            let currentsector, item;
            if (masterViewModel.sector.peek() != null) {
              currentsector = masterViewModel.sector.peek().Id;
            } else {
              currentsector = null;
            }
            if (entry.Id != currentsector) {
              //if its not the same as the current sector
              item = (
                <li>
                  <a style="text-align:left" href="#">
                    {entry.Name}
                  </a>
                </li>
              );
            } else {
              //if it is the same, make it bold.
              item = (
                <li>
                  <a style="text-align:left" href="#">
                    <b>{entry.Name}</b>
                  </a>
                </li>
              );
            }
            $(item).click(function (_e) {
              SetSector(entry, currentsector);
              location.reload();
              //e.preventDefault();
            });
            finalli.push(item);
          });
          $(quickSector).find('ul').append(finalli);
        } else {
          $(quickSector).find('ul').empty();
          let no_results = (
            <li>
              <a href="#">No Open Sectors</a>
            </li>
          );
          $(quickSector).find('ul').append(no_results);
        }
      }
    },
  });

  function SetSector(sector, currentsector) {
    if (sector.Id != currentsector) {
      //if its not the same as the current sector
      $.ajax({
        type: 'PUT',
        url: urls.Base + '/Api/v1/Sectors/' + sector.Id + '/Jobs',
        beforeSend: function (n) {
          n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
        },
        data: {
          IdsToAdd: [jobId],
          LighthouseFunction: 'SetSector',
          userId: user.Id,
        },
        cache: false,
        dataType: 'json',
        complete: function (response, _textStatus) {
          if (response.status == 200) {
            masterViewModel.JobManager.GetHistory(jobId, function (t) {
              masterViewModel.jobHistory(t);
            }); //load job history
            masterViewModel.JobManager.GetJobById(jobId, Enum.JobViewModelType.Full.Id, function (t) {
              masterViewModel.sector(t.Sector);
            }); //update status
          }
        },
      });
    } else {
      //if its the same, then remove it.
      $.ajax({
        type: 'PUT',
        url: urls.Base + '/Api/v1/Sectors/RemoveJobFromSector/' + jobId,
        beforeSend: function (n) {
          n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
        },
        data: { LighthouseFunction: 'SetSector', userId: user.Id },
        cache: false,
        dataType: 'json',
        complete: function (response, _textStatus) {
          if (response.status == 200) {
            masterViewModel.JobManager.GetHistory(jobId, function (t) {
              masterViewModel.jobHistory(t);
            }); //load job history
            masterViewModel.JobManager.GetJobById(jobId, Enum.JobViewModelType.Full.Id, function (t) {
              masterViewModel.sector(t.Sector);
            }); //update status
          }
        },
      });
    }
  }
}

////Quick Task Stuff
function InstantTaskButton() {
  var alreadyTasked = [];
  $.each(masterViewModel.teamsViewModel.taskedTeams.peek(), function (k, v) {
    if (v.CurrentStatusId != 6 && v.CurrentStatusId != 7) {
      alreadyTasked.push(v.Team.Id);
    }
  });

  $(quickTask).find('ul').empty();
  var loading = (
    <li>
      <div style="text-align: center; height: 45px">
        <i class="fa fa-refresh fa-spin fa-2x fa-fw"></i>
        <div><b id="loading_progress"></b></div>
      </div>
    </li>
  );
  $(quickTask).find('ul').append(loading);

  let lh_SectorFilterEnabled = !(
    localStorage.getItem('LighthouseSectorFilterEnabled') == 'true' ||
    localStorage.getItem('LighthouseSectorFilterEnabled') == null
  );

  var sectorFilter = null;
  if (masterViewModel.sector.peek() !== null && lh_SectorFilterEnabled === true) {
    sectorFilter = masterViewModel.sector.peek().Id;
  }

  console.log('Sector Filter is:' + sectorFilter);

  //fetch the job and check its tasking status to ensure the data is fresh and not stale on page.
  $.ajax({
    type: 'GET',
    url: urls.Base + '/Api/v1/Jobs/' + jobId + '?viewModelType=2',
    beforeSend: function (n) {
      n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
    },
    cache: false,
    dataType: 'json',
    data: { LighthouseFunction: 'QuickTaskGetJob', userId: user.Id },
    complete: function (response, textStatus) {
      if (textStatus == 'success') {
        var data = response.responseJSON;

        if (
          data.JobStatusType.Id == 1 ||
          data.JobStatusType.Id == 2 ||
          data.JobStatusType.Id == 4 ||
          data.JobStatusType.Id == 5
        ) {
          //New or Active or Tasked or Refered
          ReturnTeamsActiveAtLHQ(
            user.hq,
            sectorFilter,
            function (response) {
              if (response.responseJSON.Results.length) {
                $(quickTask).find('ul').empty();

                /////
                ///// Search Box
                /////
                let theSearch = return_search_box();
                $(theSearch).click(function (e) {
                  e.stopPropagation();
                });

                $(theSearch).keyup(function (e) {
                  e.stopPropagation();
                  $.each($(quickTask).find('ul').find('li[role!="presentation"]'), function (k, v) {
                    if ($(v)[0].innerText.toUpperCase().indexOf(e.target.value.toUpperCase()) == -1) {
                      $(v).hide();
                    } else {
                      $(v).show();
                    }
                  });
                  $.each($(quickTask).find('ul').find('li[role="presentation"]'), function (k, v) {
                    let childrenVis = false;
                    let nextChild = $(v).next();
                    // walk the neighbours of the li, if they are displayed then dont hide the pres li, otherwise hide it. wish this was a nested DOM!
                    while (nextChild != null) {
                      if ($(nextChild).css('display') != undefined) {
                        //next might not be a valid dom, cause next seems to keep going when there is no next!
                        if ($(nextChild).css('display') != 'none') {
                          //if hidden
                          childrenVis = true;
                        }
                      }
                      if ($(nextChild).length == 0 || $(nextChild).next().attr('role') == 'presentation') {
                        //if this is a valid dom, and the next one isnt pres. next wont ever stop and will just return a 0 lenght
                        nextChild = null;
                      } else {
                        nextChild = $(nextChild).next();
                      }
                    }
                    if (childrenVis != true) {
                      //hide or show the pres depending on its children
                      $(v).hide();
                    } else {
                      $(v).show();
                    }
                  });
                });
                /////
                ///// END Search Box
                /////
                $(quickTask).find('ul').append(theSearch);

                let sector = {};
                let nonsector = [];
                let localTeam = [];

                $.each(response.responseJSON.Results, function (k, v) {
                  //for every team that came back
                  if ($.inArray(v.Id, alreadyTasked) == -1) {
                    //not a currently active team on this job, so we can task them
                    var item = null;
                    if (v.Members.length == 0) {
                      item = return_li(v.Id, v.Callsign.toUpperCase(), null, v.TaskedJobCount + '');
                    } else {
                      $(v.Members).each(function (k, vv) {
                        if (vv.TeamLeader) {
                          item = return_li(
                            v.Id,
                            v.Callsign.toUpperCase(),
                            vv.Person.FirstName + ' ' + vv.Person.LastName,
                            v.TaskedJobCount + '',
                          );
                        }
                      });
                    }
                    //still create teams that have no TL
                    if (item === null) {
                      item = return_li(v.Id, v.Callsign.toUpperCase(), 'No TL', v.TaskedJobCount + '');
                    }

                    //click handler (before clone function)
                    $(item).on("click", function (e) {
                      TaskTeam(v.Id);
                      e.preventDefault();
                    });

                    //put local teams into a special array for zone and state users, copy the click functions
                    if (user.hq.EntityTypeId == 2 || user.hq.EntityTypeId == 3) {
                      let assigned = v.AssignedTo ? v.AssignedTo.Id : v.CreatedAt.Id;
                      if (assigned == masterViewModel.entityAssignedTo.peek().Id) {
                        localTeam.push($(item).clone(true));
                      }
                    }

                    if (v.Sector === null) {
                      nonsector.push(item);
                    } else {
                      var sectorName = v.Sector.Name;
                      if (sectorName in sector) {
                        sector[sectorName].push(item);
                      } else {
                        sector[sectorName] = [item];
                      }
                    }

                  }
                });

                let finalli = [];
                let drawnsectors = [];

                if (localTeam.length) {
                  finalli.push(return_lipres(`${masterViewModel.entityAssignedTo.peek().Code} Teams`));
                  $.each(localTeam, function (k, v) {
                    finalli.push(v);
                  });
                }

                //finalli.push(return_lipres(masterViewModel.sector.peek().Name+" Sector Teams"));
                $.each(sector, function (k, v) {
                  if (k in drawnsectors) {
                    finalli.push(v);
                  } else {
                    drawnsectors.push(k);
                    //if (finalli.length != 0) { finalli.push(return_lidivider()) };
                    finalli.push(return_lipres(k + ' Sector'));
                    finalli.push($(v));
                  }
                });

                if (nonsector.length) {
                  //finalli.push(return_lidivider());
                  finalli.push(return_lipres('Unsectorised Teams'));
                  $.each(nonsector, function (k, v) {
                    finalli.push(v);
                  });
                }
                $(quickTask).find('ul').append(finalli);
              } else {
                $(quickTask).find('ul').empty();
                let no_results = (
                  <li>
                    <a href="#">No Active Field Teams</a>
                  </li>
                );
                $(quickTask).find('ul').append(no_results);
              }
            },
            function (_number, _total) {
              $("#loading_progress").text(`${_number} of ${_total}`)
            },
          );
        } else {
          //job has changed status since it was opened so warn them
          $(quickTask).find('ul').empty();
          let no_results = (
            <li>
              <a href="#">Cannot task when job status is {masterViewModel.jobStatus.peek().Name}. Refresh the page!</a>
            </li>
          );
          $(quickTask).find('ul').append(no_results);
        }
      }
    },
  });
}

////Instant radio log stuff
//Oct 2022 this function has changed to
//CreateEntry
//ƒ createLogEntry(entityid,jobId, eventId, talkgroupId, talkgroupRequestId, subject, text, position, personFromId, personToId, important, restricted, actionRequired, actionReminder, tagIds, timeLogged, callback)
function submitInstantRadioLog(subject, text, timeLogged, cb) {
  masterViewModel.notesViewModel.OperationsLogManager.CreateEntry(
    masterViewModel.entityAssignedTo.peek().Id,
    jobId,
    null,
    null,
    null,
    subject || 'Instant Radio Log',
    text,
    null,
    null,
    null,
    !1,
    !1,
    false,
    null,
    [15, 6],
    timeLogged,
    function (res) {
      if (res) {
        masterViewModel.notesViewModel.loadOpsLogPage();
        cb(true);
      } else {
        cb(false);
      }
    },
  );
}

function TaskTeam(teamID) {
  var TeamIds = [];
  TeamIds.push(teamID);
  var JobIds = [];
  JobIds.push(jobId);

  $.ajax({
    type: 'POST',
    url: urls.Base + '/Api/v1/Tasking',
    beforeSend: function (n) {
      n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
    },
    data: JSON.stringify({
      TeamIds: TeamIds,
      JobIds: JobIds,
      LighthouseFunction: 'TaskTeam',
      userId: user.Id,
    }),
    cache: false,
    dataType: 'json',
    contentType: 'application/json; charset=utf-8',
    complete: function (response, textStatus) {
      if (textStatus == 'success' || textStatus == 'error') {
        //work around for beacon bug returning error 500 for no reason
        masterViewModel.teamsViewModel.loadTaskedTeams(); //load teams
        masterViewModel.JobManager.GetHistory(jobId, function (t) {
          masterViewModel.jobHistory(t);
        }); //load job history
        masterViewModel.JobManager.GetJobById(jobId, Enum.JobViewModelType.Full.Id, function (t) {
          masterViewModel.jobStatus(t.JobStatusType);
        }); //update status
      }
    },
  });
}

function return_search_box() {
  return (
    <input
      type="text"
      style="width: 95%; margin:auto"
      id="filterquicksearch"
      maxlength="30"
      class="form-control input-sm"
      placeholder="Filter"
    ></input>
  );
}

function return_li(id, callsign, teamleader) {
  if (teamleader != null) {
    return (
      <li>
        <a style="text-align:left" href="#">
          <b>{callsign}</b> -{' '}
          <small>
            {teamleader}
            <sup>TL</sup>
          </small>
        </a>
      </li>
    );
  } else {
    return (
      <li>
        <a style="text-align:left" href="#">
          <b>{callsign}</b> -{' '}
          <i>
            <small>No Members</small>
          </i>
        </a>
      </li>
    );
  }
}

function return_lipres(title) {
  return (
    <li style="text-align:left" role="presentation" class="dropdown-header">
      {title}
    </li>
  );
}

function removeOptions(selectbox) {
  for (var i = selectbox.options.length - 1; i >= 0; i--) {
    selectbox.remove(i);
  }
}

//take the clicked list option and set the complete action the value of this.
document.getElementById('CompleteTeamQuickTextBox').onchange = function () {
  masterViewModel.completeTeamViewModel.actionTaken(this.value);
};

function return_untask_button() {
  return (
    <span
      id="untask"
      class="close"
      style="
    margin-right: -12px;
    margin-top: -12px;
    margin-left: 10px;
    "
    >
      ×
    </span>
  );
}
function return_message_button() {
  return (
    <span
      id="message"
      class="close fa fa-envelope"
      style="
    margin-left: 5px;
    float: none !important;
    "
    ></span>
  );
}

$(document).ready(function () {
  moment.updateLocale('en', {
    relativeTime: {
      future: 'in %s',
      past: '%s ago',
      s: function (number, withoutSuffix) {
        return withoutSuffix ? 'now' : 'a few seconds';
      },
      m: '1m',
      mm: '%dm',
      h: '1h',
      hh: '%dh',
      d: '1d',
      dd: '%dd',
      M: '1mth',
      MM: '%dmth',
      y: '1y',
      yy: '%dy',
    },
  });

  _.each(
    [
      ['#stormtree', 'Storm', 'Tree Operations/Removal'],
      ['#stormproperty', 'Storm', 'Property Protection'],
      ['#stormsafety', 'Storm', 'Public Safety'],
      ['#stormaccess', 'Storm', 'Road/Access Clearance'],
      ['#stormrecon', 'Storm', 'Reconnaissance'],
      ['#rcrcalloff', 'RoadCrashRescue', 'Call Off'],
      ['#rcrcallextricate', 'RoadCrashRescue', 'Extrication '],
    ],
    function (args) {
      var parent = args[1],
        child = args[2];

      $(args[0]).click(function () {
        masterViewModel.completeTeamViewModel.availablePrimaryActivities.peek().forEach(function (d) {
          if (d.Name == parent) {
            masterViewModel.completeTeamViewModel.primaryActivity(d);
            masterViewModel.completeTeamViewModel.availablePrimaryTasks.subscribe(function (d) {
              d.forEach(function (d) {
                if (d.Name == child) {
                  masterViewModel.completeTeamViewModel.primaryTask(d);
                }
              });
            });
          }
        });
      });
    },
  );
});

function return_quicktaskbutton() {
  return (
    <div
      id="lighthouse_instanttask"
      style="position:relative;display:inline-block;vertical-align:middle;padding-left:3px;padding-right:3px;padding-bottom:5px;"
      class="dropdown"
    >
      <button class="btn btn-sm btn-warning dropdown-toggle" type="button" data-toggle="dropdown" id="lhtaskbutton">
        <i class="fa fa-tasks" style="padding-right: 5px;"></i>Instant Task
        <span class="caret"></span>
      </button>
      <ul class="dropdown-menu scrollable-menu"></ul>
    </div>
  );
}

function return_quicksectorbutton() {
  return (
    <div
      id="lighthouse_instantsector"
      style="position:relative;display:inline-block;vertical-align:middle;padding-left:3px;padding-right:3px;padding-bottom:5px;"
      class="dropdown"
    >
      <button class="btn btn-sm btn-info dropdown-toggle" type="button" data-toggle="dropdown" id="lhsectorbutton">
        <i class="fa fa-cubes" style="padding-right: 5px;"></i>Instant Sector
        <span class="caret"></span>
      </button>
      <ul class="dropdown-menu scrollable-menu"></ul>
    </div>
  );
}

function return_quickcategorybutton() {
  return (
    <div
      id="lighthouse_instantcategory"
      style="position:relative;display:inline-block;vertical-align:middle;padding-left:3px;padding-right:3px;padding-bottom:5px;"
      class="dropdown"
    >
      <button class="btn btn-sm btn-default dropdown-toggle" type="button" data-toggle="dropdown" id="lhcategorybutton">
        <i class="fa fa-database" style="padding-right: 5px;"></i>Instant Category
        <span class="caret"></span>
      </button>
      <ul class="dropdown-menu scrollable-menu"></ul>
    </div>
  );
}

function return_quickradiologbutton() {
  return (
    <div
      id="lighthouse_instantradiolog"
      style="position:relative;display:inline-block;vertical-align:middle;padding-left:3px;padding-right:3px;padding-bottom:5px;"
    >
      <button
        class="btn btn-sm btn-default"
        style="background-color: #837947;border-color: #837947"
        type="button"
        id="lhinstantradiologbutton"
      >
        <i class="fa fa-microphone" style="padding-right: 5px;"></i>Instant Radio Log
      </button>
    </div>
  );
}

function return_quickmessagebutton() {
  return (
    <div
      id="lighthouse_instantmessage"
      style="position:relative;display:inline-block;vertical-align:middle;padding-left:3px;padding-right:3px;padding-bottom:5px;"
    >
      <button
        class="btn btn-sm btn-default"
        style="background-color: #e24d00;border-color: #cb4f0f"
        type="button"
        id="lhinstantmessagebutton"
      >
        <i class="fa fa-envelope" style="padding-right: 5px;"></i>Compose Job Message
      </button>
    </div>
  );
}

function return_quickradiologmodal() {
  return (
    <div class="modal fade" id="instantradiologModal" role="dialog" style="display: none;">
      <div class="modal-dialog">
        <div class="modal-content">
          <div class="modal-header">
            <button type="button" class="close" data-dismiss="modal" aria-hidden="true">
              ×
            </button>
            <h4 class="modal-title">
              <i class="fa fa-microphone"></i> Instant Radio Log Entry | Job
            </h4>
          </div>
          <div class="modal-body">
            <div class="form-group" title="">
              <div class="row">
                <label class="col-md-4 col-lg-3 control-label">Callsign</label>
                <div class="col-md-8 col-lg-9">
                  <textarea id="instantRadioLogCallSign" class="form-control" rows="1"></textarea>
                </div>
                <div title=""></div>
              </div>
            </div>
            <div class="form-group" title="" id="instantRadioLogTextForm">
              <div class="row">
                <label class="col-md-4 col-lg-3 control-label">Note</label>
                <div class="col-md-8 col-lg-9">
                  <textarea id="instantRadioLogText" class="form-control"></textarea>
                </div>
              </div>
            </div>
            <div class="form-group" title="" id="instantRadioLogReceivedForm">
              <div class="row">
                <label class="col-md-4 col-lg-3 control-label">Received</label>
                <div class="col-md-8 col-lg-9">
                  <input type="text" id="instantRadioLogReceived" class="form-control" autocomplete="off" />
                  <span class="help-block" id="instantRadioLogReceivedError"></span>
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-default" data-dismiss="modal">
                Cancel
              </button>
              <button type="button" class="btn btn-info" id="submitInstantRadioLogButton">
                <span class="button-text">Submit</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function return_quicketarow() {
  return (
    <div style="display: inline-block">
      <span id="1min" class="label tag tag-darkgreen tag-disabled">
        <span class="tag-text">
          <img
            style="width:16px;vertical-align:top;margin-right:5px;margin-left:5px"
            src={lighthouseUrl + 'icons/lh.png'}
          />
          +1min
        </span>
      </span>
      <span id="5min" class="label tag tag-darkgreen tag-disabled">
        <span class="tag-text">
          <img
            style="width:16px;vertical-align:top;margin-right:5px;margin-left:5px"
            src={lighthouseUrl + 'icons/lh.png'}
          />
          +5min
        </span>
      </span>
      <span id="10min" class="label tag tag-darkgreen tag-disabled">
        <span class="tag-text">
          <img
            style="width:16px;vertical-align:top;margin-right:5px;margin-left:5px"
            src={lighthouseUrl + 'icons/lh.png'}
          />
          +10min
        </span>
      </span>
      <span id="15min" class="label tag tag-darkgreen tag-disabled">
        <span class="tag-text">
          <img
            style="width:16px;vertical-align:top;margin-right:5px;margin-left:5px"
            src={lighthouseUrl + 'icons/lh.png'}
          />
          +15min
        </span>
      </span>
      <span id="30min" class="label tag tag-darkgreen tag-disabled">
        <span class="tag-text">
          <img
            style="width:16px;vertical-align:top;margin-right:5px;margin-left:5px"
            src={lighthouseUrl + 'icons/lh.png'}
          />
          +30min
        </span>
      </span>
      <span id="60min" class="label tag tag-darkgreen tag-disabled">
        <span class="tag-text">
          <img
            style="width:16px;vertical-align:top;margin-right:5px;margin-left:5px"
            src={lighthouseUrl + 'icons/lh.png'}
          />
          +60min
        </span>
      </span>
    </div>
  );
}

function return_quicketamoment() {
  return <div style="padding-left: 5px" id="quickETAtext"></div>;
}

function checkAddressHistory() {
  var address = masterViewModel.geocodedAddress();
  if (typeof address == 'undefined') {
    // address not available yet (probably waiting for server to respond to
    // AJAX. Try again soon.
    setTimeout(checkAddressHistory, 500);
    return;
  }

  //dont allow searches if the job has not been geocoded
  if (address.Street == null && address.Locality == null && address.Latitude == null && address.Longitude == null) {
    return $('#job_view_history_container')
      .empty()
      .append(
        '<em>Unable to Perform Address Search. Address does not appear valid (Not Geocoded).<br/>' +
        (masterViewModel.canEdit()
          ? '<a href="/Jobs/' + jobId + '/Edit' + '">Please edit the job and geocode the job location.</a>'
          : 'Have an authorised user edit the job and geocode the job location.') +
        '</em>',
      );
  }

  //addresses with only GPS
  if (address.Street == null && address.Locality == null) {
    return $('#job_view_history_container')
      .empty()
      .append(
        '<em>Unable to Perform Address Search. Address does not appear valid (Only GPS Lat/Long).<br/>' +
        'Please edit the job and geocode the job location.</em>',
      );
  }

  var q;
  if (address.Street == null && address.Locality == null) {
    // address without a street or address but still geocoded
    q = address.PrettyAddress;
  } else {
    q = address.Street + ', ' + address.Locality;
  }
  q = q.substring(0, 30);

  var start = moment();
  var now = new Date();
  var end = moment();
  end.subtract(1, 'y');

  $.ajax({
    type: 'GET',
    url: urls.Base + '/Api/v1/Jobs/Search',
    beforeSend: function (n) {
      n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
    },
    data: {
      Q: q.substring(0, 30),
      StartDate: end.toISOString(),
      EndDate: start.toISOString(),
      ViewModelType: 2,
      PageIndex: 1,
      PageSize: 1000,
      SortField: 'JobReceived',
      SortOrder: 'desc',
      LighthouseFunction: 'checkAddressHistory',
      userId: user.Id,
    },
    cache: false,
    dataType: 'json',
    complete: function (response, textStatus) {
      var $job_view_history_container = $('#job_view_history_container');
      let content;
      switch (textStatus) {
        case 'success':
          if (response.responseJSON.Results.length) {
            var history_rows = {
              exact: {
                title: 'Same Address',
                key: 'exact',
                always_show: true,
                hide_old: false,
                has_old: false,
                jobs: [],
              },
              partial: {
                title: 'Apartment, Townhouse or Battleaxe',
                key: 'partial',
                always_show: false,
                hide_old: false,
                has_old: false,
                jobs: [],
              },
              neighbour: {
                title: 'Immediate Neighbours',
                key: 'neighbour',
                always_show: false,
                hide_old: false,
                has_old: false,
                jobs: [],
              },
              street: {
                title: 'Same Street',
                key: 'street',
                always_show: false,
                hide_old: true,
                has_old: false,
                jobs: [],
              },
            };
            const status_groups = {
              active: ['new', 'acknowledged', 'active', 'tasked', 'referred'],
              complete: ['complete', 'finalised'],
              cancelled: ['cancelled', 'rejected'],
            };

            if (address.StreetNumber != null) {
              var re_StreetNumber_Parts = /^(?:(\d+)\D)?(\d+)\D*/;
              var jobAddress_StreetNumber_tmp = re_StreetNumber_Parts.exec(address.StreetNumber);
              var jobAddress_StreetNumber_Max = parseInt(jobAddress_StreetNumber_tmp[2], 10);
              var index = typeof jobAddress_StreetNumber_tmp[1] == 'undefined' ? 2 : 1;
              var jobAddress_StreetNumber_Min = parseInt(jobAddress_StreetNumber_tmp[index], 10);
            }
            $.each(response.responseJSON.Results, function (k, v) {
              // Job Group
              var result_group = 'street';

              // History Job is Current Job
              if (v.Id == jobId) return true;

              // Santitise and Pre-Process Job Details (for later display)
              // Job URL
              v.url = '/Jobs/' + v.Id;
              // Adjust the Job Recieved Time
              v.JobReceived = new Date(v.JobReceived);
              // Generate the Relative Time
              v.relativeTime = moment(v.JobReceived).fromNow();
              // Is the Job Older than 14 Days
              v.isold = v.JobReceived.getTime() < now.getTime() - 14 * 24 * 60 * 60 * 1000;
              // Default value for Situation on Scene
              if (v.SituationOnScene == null) v.SituationOnScene = <em>View job for more detail</em>;
              // Job Tags
              var tagArray = [];
              $.each(v.Tags, function (tagIdx, tagObj) {
                tagArray.push(tagObj.Name);
              });
              v.tagString = tagArray.length ? tagArray.join(', ') : <em>No Tags</em>;
              // Job CSS Classes
              v.cssClasses = 'job_view_history_item job_view_history_item_status_' + v.JobStatusType.Name.toLowerCase();
              var jobGroups = [];
              $.each(status_groups, function (status_group, statuses) {
                if (statuses.indexOf(v.JobStatusType.Name.toLowerCase()) >= 0) jobGroups.push(status_group);
              });
              if (jobGroups.length)
                v.cssClasses +=
                  ' job_view_history_item_statusgroup_' + jobGroups.join(' job_view_history_item_statusgroup_');
              if (v.isold) {
                v.cssClasses += ' job_view_history_item_old';
                if (jobGroups.indexOf('active') == -1) {
                  v.cssClasses += ' job_view_history_item_toggle';
                }
              }

              // Unless we have a Street Number for Current and Historic, we can only match the street
              if (
                v.Address.StreetNumber != null &&
                address.StreetNumber != null &&
                !address.StreetNumber.match(/Lot/i) &&
                !v.Address.StreetNumber.match(/Lot/i)
              ) {
                if (v.Address.PrettyAddress == address.PrettyAddress) {
                  // Perfect Match
                  result_group = 'exact';
                } else if (v.Address.StreetNumber.replace(/\D+/g, '') == address.StreetNumber.replace(/\D+/g, '')) {
                  // Not an exact address match, so include the address in the result row
                  result_group = 'partial';
                } else {
                  var rowAddress_StreetNumber_tmp = re_StreetNumber_Parts.exec(v.Address.StreetNumber);
                  var rowAddress_StreetNumber_Max = parseInt(rowAddress_StreetNumber_tmp[2], 10);
                  var index = typeof rowAddress_StreetNumber_tmp[1] == 'undefined' ? 2 : 1;
                  var rowAddress_StreetNumber_Min = parseInt(rowAddress_StreetNumber_tmp[index], 10);
                  if (
                    Math.abs(jobAddress_StreetNumber_Min - rowAddress_StreetNumber_Max) == 2 ||
                    Math.abs(jobAddress_StreetNumber_Max - rowAddress_StreetNumber_Min) == 2
                  ) {
                    result_group = 'neighbour';
                  }
                }
              }

              // Push Job to Job Array
              history_rows[result_group].jobs.push(v);
              if (v.isold) history_rows[result_group].has_old = true;
            }); // Loop End - response.responseJSON.Results

            // Use JSX to Render
            $job_view_history_container.html(
              <div>
                {_.map(
                  _.filter(history_rows, function (row) {
                    return row.always_show || row.jobs.length;
                  }),
                  function (groupData, _groupKey) {
                    return (
                      <fieldset
                        id={'job_view_history_group_' + groupData.key}
                        class={
                          'job_view_history_group col-md-12' +
                          (groupData.hide_old ? ' job_view_history_showtoggle' : '')
                        }
                      >
                        <legend>
                          {groupData.title}
                          <span class="group_size">
                            {groupData.jobs.length + ' Job' + (groupData.jobs.length == 1 ? '' : 's')}
                          </span>
                        </legend>
                        <div class="form-group col-xs-12">
                          {groupData.jobs.length == 0 ? (
                            <div class="job_view_history_none">
                              <em>No Jobs Found</em>
                            </div>
                          ) : (
                            _.map(groupData.jobs, function (j) {
                              return (
                                <div class={j.cssClasses}>
                                  <div class="job_view_history_title">
                                    <a href={j.url} class="job_view_history_id">
                                      {j.Identifier}
                                    </a>
                                    <span class="job_view_history_address">{j.Address.PrettyAddress}</span>
                                    <span class="job_view_history_status">{j.JobStatusType.Name}</span>
                                  </div>
                                  <div class="job_view_history_situation">{j.SituationOnScene}</div>
                                  <div class="job_view_history_tags">
                                    <i class="fa fa-tags"></i>
                                    {j.tagString}
                                  </div>
                                  <div class="job_view_history_time">{j.relativeTime}</div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </fieldset>
                    );
                  },
                )}
              </div>,
            );

            // Show/Hide Handler
            var $job_view_history_toggle_old = $(
              <div class="job_view_history_toggle_old">
                <span>Show</span> Older Jobs
              </div>,
            ).click(function () {
              var $t = $(this);
              var $p = $t.closest('fieldset.job_view_history_group');
              var $old_rows = $('div.job_view_history_item_toggle', $p);
              var toshow = $old_rows.filter(':hidden').length > 0;
              $old_rows.toggle(toshow);
              $('span', $t).text(toshow ? 'Hide' : 'Show');
            });
            $('fieldset.job_view_history_showtoggle').each(function (k, v) {
              var $v = $(v);
              if ($('div.job_view_history_item_toggle', $v).length) {
                $('div.form-group', $v).append($job_view_history_toggle_old);
              }
            });

            // We've Inserted the History - Stop Here
            return;
          }
          content = '<em>Address Search - No History</em>';
          break;
        case 'error':
          content = '<em>Unable to Perform Address Search</em>';
          break;
        case 'nocontent':
          content = '<em>Address Search returned Unexpected Data</em>';
          break;
        case 'timeout':
          content = '<em>Address Search Timed Out</em>';
          break;
        case 'abort':
          content = '<em>Address Search Aborted</em>';
          break;
        case 'parsererror':
          content = '<em>Address Search returned Unexpected Data</em>';
          break;
      }

      // Showing an Error Message
      $job_view_history_container.html(content);
    },
  });
}

setTimeout(checkAddressHistory, 400);

// wait for teams to have loaded
function whenTeamsAreReady(cb) {
  //when external vars have loaded
  if ((typeof masterViewModel != 'undefined') & (masterViewModel.teamsViewModel.teamsLoaded.peek() == true)) {
    console.log('teams already loaded');
    cb();
  } else {
    var waiting = setInterval(function () {
      //run every 1sec until we have loaded the page (dont hate me Sam)
      if ((typeof masterViewModel != 'undefined') & (masterViewModel.teamsViewModel.teamsLoaded.peek() == true)) {
        console.log('teams are ready');
        clearInterval(waiting); //stop timer
        cb(); //call back
      }
    }, 200);
  }
}


// wait for job to have loaded
function whenJobIsReady(cb) {
  //when external vars have loaded
  if (masterViewModel.jobLoaded()) {
    cb(); //call back straight away
  } else {
    var waiting = setInterval(function () {
      //run every 1sec until we have loaded the page (dont hate me Sam)
      if (masterViewModel.jobLoaded() == true) {
        clearInterval(waiting); //stop timer
        cb(); //call back
      }
    }, 200);
  }
}

// wait for job to have loaded
function whenLighthouseIsReady(cb) {
  //when external vars have loaded
  if (typeof lighthouseUrl !== 'undefined') {
    cb(); //call back straight away
  } else {
    var waiting = setInterval(function () {
      //run every 1sec until we have loaded the page (dont hate me Sam)
      if (typeof lighthouseUrl !== 'undefined') {
        clearInterval(waiting); //stop timer
        cb(); //call back
      }
    }, 200);
  }
}

//checkbox for hide completed tasking

function renderSectorFilterCheckBox() {
  return (
    <span class="pull-right h6">
      <span id="lighthouseSectorFilterEnabled" class="fa fa-lg"></span>
      <img
        style="width:16px;vertical-align:top;margin-right:5px;margin-left:5px"
        src={lighthouseUrl + 'icons/lh-black.png'}
      />{' '}
      Instant Filter by Sector
    </span>
  );
}

function renderCheckBox() {
  return (
    <span class="pull-right h6">
      <span id="lighthouseEnabled" class="fa fa-lg"></span>
      <img
        style="width:16px;vertical-align:top;margin-right:5px;margin-left:5px"
        src={lighthouseUrl + 'icons/lh-black.png'}
      />{' '}
      Collapse Completed Tasking
    </span>
  );
}

function untaskTeamFromJob(TeamID, JobID, TaskingID) {
  $.ajax({
    type: 'DELETE',
    url: urls.Base + '/Api/v1/Tasking/' + TaskingID,
    beforeSend: function (n) {
      n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
    },
    data: {
      Id: TaskingID,
      TeamId: TeamID,
      JobId: JobID,
      LighthouseFunction: 'untaskTeamFromJob',
      userId: user.Id,
    },
    cache: false,
    dataType: 'json',
    complete: function (response, textStatus) {
      if (textStatus == 'success') {
        masterViewModel.teamsViewModel.loadTaskedTeams(); //load teams
        masterViewModel.JobManager.GetHistory(jobId, function (t) {
          masterViewModel.jobHistory(t);
        }); //load job history
        masterViewModel.JobManager.GetJobById(jobId, Enum.JobViewModelType.Full.Id, function (t) {
          masterViewModel.jobStatus(t.JobStatusType);
        }); //update status
      }
    },
  });
}

function pad(n, z) {
  z = z || '0';
  n = n + '';
  return n.length >= 2 ? n : new Array(2 - n.length + 1).join(z) + n;
}

function radians(n) {
  return n * (Math.PI / 180);
}
function degrees(n) {
  return n * (180 / Math.PI);
}

function getBearing(startLat, startLong, endLat, endLong) {
  startLat = radians(startLat);
  startLong = radians(startLong);
  endLat = radians(endLat);
  endLong = radians(endLong);

  var dLong = endLong - startLong;

  var dPhi = Math.log(Math.tan(endLat / 2.0 + Math.PI / 4.0) / Math.tan(startLat / 2.0 + Math.PI / 4.0));
  if (Math.abs(dLong) > Math.PI) {
    if (dLong > 0.0) dLong = -(2.0 * Math.PI - dLong);
    else dLong = 2.0 * Math.PI + dLong;
  }

  return (degrees(Math.atan2(dLong, dPhi)) + 360.0) % 360.0;
}

function getCardinal(angle) {
  /**
   * Customize by changing the number of directions you have
   * We have 8
   */
  const degreePerDirection = 360 / 8;

  /**
   * Offset the angle by half of the degrees per direction
   * Example: in 4 direction system North (320-45) becomes (0-90)
   */
  const offsetAngle = angle + degreePerDirection / 2;

  return offsetAngle >= 0 * degreePerDirection && offsetAngle < 1 * degreePerDirection
    ? 'North'
    : offsetAngle >= 1 * degreePerDirection && offsetAngle < 2 * degreePerDirection
      ? 'NE'
      : offsetAngle >= 2 * degreePerDirection && offsetAngle < 3 * degreePerDirection
        ? 'East'
        : offsetAngle >= 3 * degreePerDirection && offsetAngle < 4 * degreePerDirection
          ? 'SE'
          : offsetAngle >= 4 * degreePerDirection && offsetAngle < 5 * degreePerDirection
            ? 'South'
            : offsetAngle >= 5 * degreePerDirection && offsetAngle < 6 * degreePerDirection
              ? 'SW'
              : offsetAngle >= 6 * degreePerDirection && offsetAngle < 7 * degreePerDirection
                ? 'West'
                : 'NW';
}

//-- Define radius function
if (typeof Number.prototype.toRad === 'undefined') {
  Number.prototype.toRad = function () {
    return (this * Math.PI) / 180;
  };
}

//-- Define degrees function
if (typeof Number.prototype.toDeg === 'undefined') {
  Number.prototype.toDeg = function () {
    return this * (180 / Math.PI);
  };
}

function fetchHqDetails(search, cb) {
  var hq = {};
  $.ajax({
    type: 'GET',
    url: urls.Base + '/Api/v1/Headquarters/Search?Name=' + search,
    beforeSend: function (n) {
      n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
    },
    cache: false,
    dataType: 'json',
    complete: function (response, textStatus) {
      if (textStatus == 'success') {
        if (response.responseJSON.Results.length) {
          var v = pickHeadquarters(response.responseJSON.Results, search);
          hq.Entity = v.Entity;
          v.Entity.EntityTypeId = 1; //shouldnt be using entity for filters, so add the missing things
          hq.HeadquartersStatus = v.HeadquartersStatusType.Name;
          fetchHqAccreditations(v.Id, function (acred) {
            hq.acred = [];
            $.each(acred, function (k, v) {
              if (v.HeadquarterAccreditationStatusType.Id == 1) {
                //1 is available. everything else is bad. only return what is avail
                hq.acred.push(v.HeadquarterAccreditationType.Name);
              }
            });
            if (
              typeof hq.contacts !== 'undefined' &&
              typeof hq.currentJobCount !== 'undefined' &&
              typeof hq.currentTeamCount !== 'undefined'
            ) {
              //lazy mans way to only return once all the data is back
              cb(hq);
            }
          });
          fetchHqJobCount(v.Id, function (jobcount) {
            hq.currentJobCount = jobcount; //return a count
            if (
              typeof hq.contacts !== 'undefined' &&
              typeof hq.acred !== 'undefined' &&
              typeof hq.currentTeamCount !== 'undefined'
            ) {
              //lazy mans way to only return once all the data is back
              cb(hq);
            }
          });
          fetchHqTeamCount(v.Id, function (teamcount) {
            hq.currentTeamCount = teamcount; //return a count
            if (
              typeof hq.contacts !== 'undefined' &&
              typeof hq.acred !== 'undefined' &&
              typeof hq.currentJobCount !== 'undefined'
            ) {
              //lazy mans way to only return once all the data is back
              cb(hq);
            }
          });
          fetchHqContacts(v.Id, function (contacts) {
            //lazy mans way to only return once all the data is back
            hq.contacts = contacts; //return them all
            if (
              typeof hq.currentJobCount !== 'undefined' &&
              typeof hq.acred !== 'undefined' &&
              typeof hq.currentTeamCount !== 'undefined'
            ) {
              cb(hq);
            }
          });
        }
      }
    },
  });
}

function fetchHqAccreditations(HQId, cb) {
  $.ajax({
    type: 'GET',
    url: urls.Base + '/Api/v1/HeadquarterAccreditations/' + HQId,
    beforeSend: function (n) {
      n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
    },
    cache: false,
    dataType: 'json',
    complete: function (response, textStatus) {
      if (textStatus == 'success') {
        cb(response.responseJSON.HeadquarterAccreditationMappings);
      }
    },
  });
}

function fetchHqJobCount(HQId, cb) {
  $.ajax({
    type: 'GET',
    url:
      urls.Base +
      '/Api/v1/Jobs/Search?StartDate=&EndDate=&Hq=' +
      HQId +
      '&JobStatusTypeIds%5B%5D=2&JobStatusTypeIds%5B%5D=1&JobStatusTypeIds%5B%5D=5&JobStatusTypeIds%5B%5D=4&ViewModelType=5&PageIndex=1&PageSize=100',
    beforeSend: function (n) {
      n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
    },
    cache: false,
    dataType: 'json',
    complete: function (response, textStatus) {
      if (textStatus == 'success') {
        cb(response.responseJSON.TotalItems); //return the count of how many results.
      }
    },
  });
}

function fetchHqTeamCount(HQId, cb) {
  $.ajax({
    type: 'GET',
    url:
      urls.Base +
      '/Api/v1/Teams/Search?StatusStartDate=&StatusEndDate=&AssignedToId=' +
      HQId +
      '&StatusTypeId%5B%5D=3&IncludeDeleted=false&PageIndex=1&PageSize=200&SortField=CreatedOn&SortOrder=desc',
    beforeSend: function (n) {
      n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
    },
    cache: false,
    dataType: 'json',
    complete: function (response, textStatus) {
      if (textStatus == 'success') {
        cb(response.responseJSON.TotalItems); //return the count of how many results.
      }
    },
  });
}

function fetchHqContacts(HQId, cb) {
  $.ajax({
    type: 'GET',
    url:
      urls.Base +
      '/Api/v1/Contacts/Search?HeadquarterIds=' +
      HQId +
      '&PageIndex=1&PageSize=50&SortField=createdon&SortOrder=asc',
    beforeSend: function (n) {
      n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
    },
    cache: false,
    dataType: 'json',
    complete: function (response, textStatus) {
      if (textStatus == 'success') {
        cb(response.responseJSON.Results); //return everything as they are all useful
      }
    },
  });
}

function fetchAccreditations(cb) {
  $.ajax({
    type: 'GET',
    url: urls.Reports + '/Headquarters',
    beforeSend: function (n) {
      n.setRequestHeader('Authorization', 'Bearer ' + user.accessToken);
    },
    data: {
      LighthouseFunction: 'fetchAccreditations',
      userId: user.Id,
      StartDate: moment().format('Y-MM-DD HH:mm:ss'),
      EndDate: moment().format('Y-MM-DD HH:mm:ss'),
      ReportId: 22,
      EquipmentLeftOnly: false,
    },
    cache: false,
    dataType: 'html',
    complete: function (response, _textStatus) {
      let page = $.parseHTML(response.responseText);
      let table = $(page).find('#reportTable');
      cb && cb(tableToObj(table[0]));
    },
  });
}

//take a html table and turn it into a javascript object
function tableToObj(table) {
  var rows = table.rows;
  var propCells = rows[0].cells;
  var propNames = [];
  var results = {};
  var obj, cells;

  // Use the first row for the property names
  // Could use a header section but result is the same if
  // there is only one header row
  for (var i = 0, iLen = propCells.length; i < iLen; i++) {
    propNames.push(propCells[i].textContent || propCells[i].innerText);
  }

  // Use the rows for data
  // Could use tbody rows here to exclude header & footer
  // but starting from 1 gives required result
  for (var j = 1, jLen = rows.length; j < jLen; j++) {
    cells = rows[j].cells;
    obj = {};

    for (var k = 0; k < iLen; k++) {
      obj[propNames[k]] = cells[k].textContent || cells[k].innerText;
    }
    // return as a key value pair on obj.Code
    results[obj.Code] = obj;
  }
  return results;
}

//Watch the messages div and react to changes by adding the forward button & tplus time stamps
//this will be self called after adding in the DOM's
function editRfaFormDOMWatcher() {
  let $target = $(`#editRfaForm`);
  if ($target.length > 0) {
    // Now we watch for new elements
    const observer = new MutationObserver((_r) => {
      var $targetElements = $('.job-details-page div[data-bind="foreach: messages"] div em:not(:has(#forwardMessage))');

      $targetElements.each(function (_v) {
        var $daddy = $(this);

        var $t = $(this).find('a strong');
        let messageID = $t.text();

        let url = `/Messages/Create?lhforward=${messageID}`;
        let newDom = (
          <a target="_blank" href={url} class="nounderline" id="forwardMessage">
            <i
              class="close fa fa-share"
              style="margin-left: 5px; float: none !important;"
              title="Forward message"
              lh-data={messageID}
            ></i>
          </a>
        );
        $daddy.append(newDom);
      });

      $(
        'div[data-bind="foreach: messages"] .text-muted:not([lhTPlus])',
      ).each(function (_r) {
        // weird race condition where they already have the attrib
        var $thing = $(this);
        if ($thing.attr('lhTPlus') === undefined || $thing.attr('lhTPlus') === false) {
          let res = $thing.text().match(/^(?:Received|Created) (?:at|on) (.+) by (.+)$/);
          if (res && res.length) {
            whenJobIsReady(function () {
              //another race conditon!
              if ($thing.attr('lhTPlus') === undefined || $thing.attr('lhTPlus') === false) {
                let tPlusText = returnTTime(res[1]);
                $thing.attr('lhTPlus', tPlusText);
                $thing.text($thing.text().replace(res[1], `${res[1]} (${tPlusText})`));
              }
            });
          }
        }
      });
    });
    observer.observe($target.parent()[0].parentNode, {
      childList: true,
      subtree: true,
    });
  }
}

function parse_query_string(query) {
  var vars = query.split('&');
  var query_string = {};
  for (var i = 0; i < vars.length; i++) {
    var pair = vars[i].split('=');
    // If first entry with this name
    if (typeof query_string[pair[0]] === 'undefined') {
      query_string[pair[0]] = decodeURIComponent(pair[1]);
      // If second entry with this name
    } else if (typeof query_string[pair[0]] === 'string') {
      var arr = [query_string[pair[0]], decodeURIComponent(pair[1])];
      query_string[pair[0]] = arr;
      // If third or later entry with this name
    } else {
      query_string[pair[0]].push(decodeURIComponent(pair[1]));
    }
  }
  return query_string;
}