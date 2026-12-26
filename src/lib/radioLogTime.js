import moment from 'moment';

/** How Beacon's datetimepicker shows a time, e.g. "27/12/2026 10:21". */
export const RECEIVED_FORMAT = 'DD/MM/YYYY HH:mm';

/**
 * The logged time for an Instant Radio Log, from the text in its Received field.
 *
 * @param {string} text
 * @param {Date|number} [now]
 * @returns {{timeLogged: string}|{error: string}}  timeLogged is local time with offset
 */
export function radioLogTime(text, now = Date.now()) {
  const received = moment((text || '').trim(), RECEIVED_FORMAT, true);
  if (!received.isValid()) return { error: 'Enter the date and time as DD/MM/YYYY HH:mm.' };
  if (received.isAfter(now)) return { error: "The received time can't be in the future." };
  return { timeLogged: received.format() };
}
