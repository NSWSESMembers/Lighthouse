/**
 * smsHelpers.js
 *
 * Recipient list and prefill-text building for the "Send SMS" modal.
 * Extracted from main.js's VM() `attachSendSMSModal`; the modal-show/bootstrap
 * glue stays in main.js, these are just the pure data-prep pieces.
 */

/**
 * @param {object} team  a Team view-model
 * @returns {{id: any, name: string, isTeamLeader: boolean}[]}
 */
export function buildSmsRecipientsFromTeam(team) {
    return team.members().map(t => ({
        id: t.Person.Id,
        name: t.Person.FirstName + ' ' + t.Person.LastName,
        isTeamLeader: t.TeamLeader,
    }));
}

/**
 * Prefill when opening the modal from a Tasking (existing job/team pairing).
 * @param {object} tasking
 * @returns {{taskId: any, headerLabel: string, initialText: string}}
 */
export function buildSmsPrefillFromTasking(tasking) {
    return {
        taskId: tasking.job.id(),
        headerLabel: `Send SMS - Incident: ${tasking.job.identifier()}`,
        initialText: `Re: Inc ${tasking.job.identifier()} at ${tasking.job.address.prettyAddress()}: `,
    };
}

/**
 * Prefill when opening the modal from a Job directly (assumed new tasking,
 * i.e. "Task & SMS"), so the text starts with "TASKED:".
 * @param {object} job
 * @returns {{taskId: any, headerLabel: string, initialText: string}}
 */
export function buildSmsPrefillFromJob(job) {
    const initialText = [
        'TASKED:',
        job.priorityName(),
        job.typeShort() + job.categoriesNameNumberDash(),
        job.entityAssignedTo?.code(),
        job.identifier(),
        job.contactFirstName(),
        job.contactLastName(),
        job.address?.prettyAddress(),
        job.contactPhoneNumber(),
        job.tagsCsv(),
        job.situationOnScene(),
    ]
        .filter(value => value) // Remove empty or undefined values
        .join(' ')
        .toUpperCase();

    return {
        taskId: job.id(),
        headerLabel: `Send SMS - Incident: ${job.identifier()}`,
        initialText,
    };
}

/** The longest message LAD will send. */
export const SMS_MAX_LENGTH = 500;

/**
 * One "TASKED:" message for several new taskings. Past the limit the incidents
 * aren't listed and the team is sent to Beacon. One job reads as it always has.
 * @param {object[]} jobs
 * @returns {{taskId: any, headerLabel: string, initialText: string}}
 */
export function buildSmsPrefillFromJobs(jobs) {
    if (jobs.length === 1) return buildSmsPrefillFromJob(jobs[0]);
    const listed = 'TASKED: ' + jobs
        .map(job => buildSmsPrefillFromJob(job).initialText.replace(/^TASKED: /, ''))
        .join(', ');
    return {
        taskId: null, // no one incident to file it against
        headerLabel: `Send SMS - ${jobs.length} incidents`,
        initialText: listed.length > SMS_MAX_LENGTH
            ? 'TASKED: MULTIPLE INCIDENTS TASKED TO TEAM - CHECK BEACON'
            : listed,
    };
}
