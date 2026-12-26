/* eslint-disable @typescript-eslint/no-this-alias */
/*
  The "Generate" window on the Storm template's Current Situation block: a
  weather sentence from the event details, then the HQ's incident numbers
  since a chosen time. A forecast leaves the numbers out unless asked for.
*/

import ko from 'knockout';
import moment from 'moment';
import { summarize } from '../../summary/data/summaryCounts.js';
import { statsSentences, weatherSentence } from '../lib/situation.js';
import { errorText } from '../../shared/beacon.js';

/**
 * @param {object} deps
 * @param {object} deps.client  BeaconClient (job.summary)
 * @param {{host: string, userId: string, hqIds: string[]}} deps.params
 * @param {() => string|null} deps.token  observable holding the Beacon token
 * @param {{type: Function, location: Function}} deps.details  the event details observables
 * @param {(text: string) => void} deps.insert
 * @param {() => void} deps.close
 * @param {Date} [deps.now]
 */
export function SituationGeneratorVM(deps) {
  const self = this;
  const { client, params, token, details } = deps;
  const from = moment(deps.now || new Date()).subtract(24, 'hours');

  self.timing = ko.observable('impacting');
  self.startDate = ko.observable(from.format('YYYY-MM-DD'));
  self.startTime = ko.observable(from.format('HH:mm'));
  self.eventType = ko.pureComputed(() => details.type());

  // Ticked for an event under way, not for a forecast; choosing either resets it.
  self.includeStats = ko.observable(true);

  self.stats = ko.observable(null);
  self.loading = ko.observable(false);
  self.error = ko.observable('');

  let latest = 0;
  self.load = async () => {
    const request = ++latest;
    const start = moment(`${self.startDate()} ${self.startTime()}`, 'YYYY-MM-DD HH:mm', true);
    const end = deps.now || new Date();
    self.stats(null);
    self.error('');
    self.loading(false);
    if (!start.isValid() || start.toDate() >= end) return self.error('Choose a start date and time in the past.');
    if (!token()) return undefined; // loads when the token arrives
    self.loading(true);
    try {
      const report = await client.job.summary(
        params.hqIds.map((id) => ({ Id: id })),
        start.toDate(),
        end,
        { host: params.host, userId: params.userId, token: token() },
      );
      if (request === latest) self.stats(summarize(report));
    } catch (error) {
      if (request === latest) self.error(`Couldn’t get the incident numbers. ${errorText(error, 'the IAP Generator')}`);
    }
    if (request === latest) self.loading(false);
    return undefined;
  };

  const subscriptions = [
    self.timing.subscribe((timing) => self.includeStats(timing !== 'forecast')),
    self.startDate.subscribe(self.load),
    self.startTime.subscribe(self.load),
    token.subscribe(() => {
      if (!self.stats() && !self.loading()) self.load();
    }),
  ];

  self.waiting = ko.pureComputed(() => !token());
  self.text = ko.pureComputed(() => {
    const location = details.location();
    const weather = weatherSentence({ type: details.type(), location, forecast: self.timing() === 'forecast' });
    const stats = self.stats();
    if (!stats || !self.includeStats()) return weather;
    return `${weather} ${statsSentences({ startDate: self.startDate(), startTime: self.startTime(), location, stats })}`;
  });

  self.busy = ko.pureComputed(() => self.includeStats() && self.loading());

  self.dispose = () => subscriptions.forEach((s) => s.dispose());
  self.close = () => deps.close();
  self.insert = () => {
    deps.insert(self.text());
    deps.close();
  };

  self.load();
}
