export function buildJobPopupKO() {
  return `
  <div class="job-popup" data-bind="with: job">
    <!-- Header -->
    <div id="jobIdentifier"
         class="fw-bold text-center"
         style="color:white;background: black">
         <span class="no-drag" data-bind="text: identifier"></span>
         <em class="fa fa-fw fa-share-alt" data-bind="visible: icemsIncidentIdentifier, attr:{ title: icemsIncidentIdentifier }, css: { 'text-danger': hasUnacceptedNotifications() }, flashTextOnChange: hasUnacceptedNotifications"></em>
         </div>
    <div id="jobType"
         class="fw-bold text-center"
         style="color:white;"
         data-bind="style: { backgroundColor: bannerBGColour},
                    text: typeName() + ' - ' + statusName(),
                    flashTextOnChange: typeName() + ' - ' + statusName()"></div>

    <div id="jobPriority"
         class="text-center"
         style="color:white;"
         data-bind="style: { backgroundColor: bannerBGColour}">
      <span id="priAndCat" data-bind="text: priorityName +' '+categoriesName, flashTextOnChange: priorityName() + ' ' + categoriesName()"></span>
    </div>
    <!-- Unacknowledged Notifications Warning -->
    <!-- ko if: hasUnacceptedNotifications() -->
            <div class="alert alert-danger d-flex align-items-center justify-content-center py-1 px-2 mb-1 mt-1 text-center"
              data-bind="click: $root.displayTimelineForJob, clickBubble: false"
              role="button"
              title="Open timeline"
              style="cursor: pointer; font-size: 0.875rem;">
      <i class="fa fa-bell me-2"></i>
      <span class="fw-semibold">Unacknowledged ICEMS notifications</span>
    </div>
    <!-- /ko -->
    <!-- New line to show tag.Name if actionRequiredTags has length -->
    <div id="actionRequiredTags" class="text-center d-flex flex-wrap mt-1"
         data-bind="visible: actionRequiredTags().length > 0, click: $root.displayTimelineForJob, clickBubble: false, foreach: actionRequiredTagsGrouped"
         role="button" title="Open timeline" style="cursor: pointer;">
        <span data-bind="class: tag.returnTagClass" style="cursor: pointer; width: 100%;">
          <i data-bind="class: tag.returnTagIcon"></i> <span data-bind="text: label"></span>
        </span>
      </div>
<!-- Assign to Team Dropdown -->
    <div class="text-center mt-2">
      <div class="dropdown d-inline-block" data-bind="bsDropdownOpen: $root.job.instantTask.dropdownOpen">
        <button class="btn btn-small dropdown-toggle btn-outline-primary" type="button" id="assignTeamBtn"
                title="Task Team"
                data-bs-toggle="dropdown" aria-haspopup="true" aria-expanded="false" data-bind="disable: !canTaskJob()">
                                <i class="fa fa-solid fa-user-plus"></i>

        </button>
        <button type="button" class="btn btn-small btn-outline-secondary"
                      title="Job Timeline"
                      data-bind="click: $root.displayTimelineForJob, clickBubble: false">
                      <i class="fas fa-list"></i>
        </button>
        <button type="button" class="btn btn-small btn-outline-secondary"
                      title="Job Timeline"
                      data-bind="click: $root.openNewOpsLogModal, clickBubble: false">
                <span class="position-relative d-inline-block" style="left: -3px; width:1.5em; height:1em; line-height:1;" aria-hidden="true">
                  <i class="fa fa-book"></i>
                  <i class="fa fa-plus position-absolute" style="top:-4px; left:21px; font-size:0.7em;"></i>
                </span>
        </button>
        <button type="button" class="btn btn-small btn-outline-secondary"
                      title="Open In Beacon"
                      data-bind="click: openBeaconJobDetails, clickBubble: false">
                      <i class="fas fa-external-link-alt"></i>
        </button>   
        <button type="button" class="btn btn-small btn-outline-secondary"
                      title="Refresh"
                      data-bind="click: refreshDataAndTasking, clickBubble: false">
                      <i class="fa fa-sync"></i>
                  </button>                 
           <ul class="dropdown-menu p-2  job-taskteam-dropdown"
       data-bind="attr: { id: 'tmAssignTeamMenu-' + $root.job.id, 'aria-labelledby': 'tmAssignTeamBtn-' + $root.job.id }"
       style="min-width: 260px;"
       data-bs-popper="static">
       <li class="mb-2">
           <input type="text"
               class="form-control form-control-sm"
               placeholder="Filter teams…"
               data-bind="textInput: $root.job.instantTask.popupTeamFilter, valueUpdate: 'afterkeydown'">
       </li>
       <li>
           <hr class="dropdown-divider">
       </li>
       <li>
           <div
               style="max-height: 220px; overflow-y: auto; overflow-x: hidden; width: 260px;">
               <!-- ko if: $root.job.instantTask.popupFilteredTeams().length > 0 -->
               <!-- ko foreach: $root.job.instantTask.popupFilteredTeams -->
               <button type="button"
                   class="dropdown-item text-start py-1"
                   data-bind="click: taskTeamToJobWithConfirm, 
                              event: { mouseenter: mouseInTeamInInstantTaskPopup, mouseleave: mouseOutTeamInInstantTaskPopup }">
                   <div class="d-flex align-items-center">
                       <strong class="flex-grow-1"
                           data-bind="text: team.callsign() || ''"></strong>
                       <!-- ko if: isSuggested -->
                       <span class="fast-tooltip ms-2 flex-shrink-0" data-bind="fastTooltip: suggestionReason">
                           <i class="fa fa-robot text-primary"></i>
                       </span>
                       <!-- /ko -->
                   </div>
                   <div class="small text-muted"
                       data-bind="text: currentTaskingSummary()">
                   </div>
                   <div class="small text-muted"
                       data-bind="text: summaryLine">
                   </div>
                   <!-- ko if: routeLoading -->
                   <div class="small text-muted fst-italic">
                       <span class="spinner-border spinner-border-sm" style="width: 0.7em; height: 0.7em;" role="status"></span>
                       Calculating travel time…
                   </div>
                   <!-- /ko -->
               </button>
               <!-- /ko -->
               <!-- /ko -->
               <!-- ko if: $root.job.instantTask.popupFilteredTeams().length === 0 -->
               <div class="text-muted text-center py-2">
                   No results found.
               </div>
               <!-- /ko -->
           </div>
       </li>
     </ul>
      </div>
    </div>
    <!-- Address -->
    <div class="text-center fw-bold mt-2"><span class="no-drag" data-bind="text: (address.prettyAddress && address.prettyAddress()) || '', flashTextOnChange: (address.prettyAddress && address.prettyAddress()) || ''"></span></div>
    <!-- ko if: address.additionalAddressInfo() -->
    <div class="text-center text-muted mt-2><span class="no-drag" data-bind="text: (address.additionalAddressInfo()) || ''"></span></div>
    <!-- /ko -->

    <div id="JobDetails" style="padding-top:10px;width:100%;margin:auto">
      <!-- SoS -->
      <div id="JobSoS" class="text-center"><span data-bind="visible: !!situationOnScene(), text: situationOnScene, flashTextOnChange: situationOnScene"></span></div>
      <div class="text-center no-drag" data-bind="visible: !situationOnScene()"><i>No situation on scene available.</i></div>

      <!-- Tags -->
      <div id="JobTags" class="text-center d-flex flex-wrap mt-1" data-bind="foreach: tags">
        <span data-bind="class: returnTagClass" style="cursor: default;">
          <i data-bind="class: returnTagIcon"></i> <span data-bind="text: name"></span>
        </span>
      </div>

      <!-- Taskings: loading / table / empty -->
      <div class="table-responsive job-popup_taskings">
      <div data-bind="visible: taskings().length > 0" style="padding-top:10px">
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <thead>
            <tr style="text-align:left;background:#f8f9fa">
              <th style="padding:6px 8px;border-bottom:1px solid #ddd">Team</th>
              <th style="padding:6px 8px;border-bottom:1px solid #ddd">Status</th>
              <th style="padding:6px 8px;border-bottom:1px solid #ddd">Updated</th>
              <th style="padding:6px 8px;border-bottom:1px solid #ddd">Actions</th>
            </tr>
          </thead>
          <tbody data-bind="fadeForeach: { data: sortedTaskings, afterRender:$root.updatePopup}">
            <tr data-bind="event: {
            mouseenter: $root.drawCrowsFliesToAssetFromTasking,
            mouseleave: $root.removeCrowsFlies
            }, click: $root.onTaskingRowClick,
            css: { 'job-popup__tasking-row': hasTeam(), 'job-popup__tasking-row--no-job': !hasTeam() }">
              <td style="padding:4px 8px;border-bottom:1px solid #eee"
                  data-bind="text: teamCallsign"></td>
              <td style="padding:4px 8px;border-bottom:1px solid #eee">
                <!-- Same status menu as the Incidents list's taskings table -->
                <div class="dropdown">
                  <button class="team-status-button dropdown-toggle"
                      type="button"
                      data-bs-toggle="dropdown"
                      data-bs-auto-close="outside"
                      data-bs-boundary="viewport"
                      data-bind="text: currentStatus,
                                 css: tagColorFromStatus(),
                                 flashOnChange: currentStatus,
                                 click: onStatusDropdownToggleClick">
                  </button>
                  <div class="dropdown-menu team-tasking-dropdown-menu tasking-dropdown-menu p-2 shadow">
                    <!-- ko template: { name: 'tasking-status-menu-template' } --><!-- /ko -->
                  </div>
                </div>
              </td>
              <td style="padding:4px 8px;border-bottom:1px solid #eee">
                <div data-bind="text: statusTimeAgoLabel"></div>
                <!-- ko with: etaInfo -->
                <div class="eta-line" data-bind="text: clockLabel, css: lineClass, fastTooltip: title"></div>
                <!-- /ko -->
              </td>
              <td style="padding:4px 8px;border-bottom:1px solid #eee">
                <div class="btn-group btn-group-sm" role="group" aria-label="Tasking actions">               
                  <button type="button" class="btn btn-small btn-outline-secondary"
                      title="Route to Asset"
                      data-bind="click: $root.drawRouteToAsset, disable: !team || !team.trackableAndIsFiltered(), clickBubble: false">
                      <!-- ko if: !$root.routeLoading() -->
                      <i class="fa fa-solid fa-car"></i>
                      <!-- /ko -->
                      <!-- ko if: $root.routeLoading() -->
                      <span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                      <!-- /ko -->
                  </button>
                  <button type="button" class="btn btn-small btn-outline-secondary"
                      title="Fit Bounds"
                      data-bind="click: $root.fitBoundsWithTasking, disable: !team || !team.trackableAndIsFiltered(), clickBubble: false">
                      <i class="fa fa-solid fa-object-group"></i>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
</div>
      <div class="text-center text-muted" data-bind="visible: taskingLoading()">
        <div class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></div>
        <span class="ms-1">Loading taskings…</span>
      </div>
      <div class="text-center text-muted" data-bind="visible: !taskingLoading() && taskings().length === 0">
        No taskings yet.
      </div>
      <!-- Footer -->
      <span style="font-weight:bold;font-size:smaller;display:block;text-align:center">
        <hr style="height:1px;margin-top:5px;margin-bottom:5px">
        <span data-bind="text: 'Received at ' + receivedAt"></span><br>
        <span data-bind="text: entityAssignedTo.name"></span>
      </span>
    </div>
  </div>`;
}