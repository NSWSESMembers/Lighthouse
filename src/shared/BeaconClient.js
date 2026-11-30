/*
  This file acts as our interface to the Beacon REST API.

  Every module's transport goes through ./BeaconClient/core/request.js
  (request / requestPaginated). All functions return Promises and reject with
  a BeaconApiError on a non-2xx response, except the handful of tasking/message
  writes that Beacon spuriously 500s (those resolve null -- see nullOnError).
*/

import * as job from './BeaconClient/job.js';
import * as asset from './BeaconClient/asset.js';
import * as nitc from './BeaconClient/nitc.js';
import * as operationslog from './BeaconClient/operationslog.js';
import * as resources from './BeaconClient/resources.js';
import * as team from './BeaconClient/team.js';
import * as unit from './BeaconClient/unit.js';
import * as entities from './BeaconClient/entities.js';
import * as tasking from './BeaconClient/tasking.js';
import * as notifications from './BeaconClient/notifications.js';
import * as geoservices from './BeaconClient/geoservices.js';
import * as tags from './BeaconClient/tags.js';
import * as sectors from './BeaconClient/sectors.js';
import * as frao from './BeaconClient/frao.js';
import * as contacts from './BeaconClient/contacts.js';
import * as messages from './BeaconClient/messages.js';
import * as suppliers from './BeaconClient/suppliers.js';
import * as images from './BeaconClient/images.js';
import * as icems from './BeaconClient/icems.js';
import * as people from './BeaconClient/people.js';
import * as users from './BeaconClient/users.js';
import * as events from './BeaconClient/events.js';
import * as aircraft from './BeaconClient/aircraft.js';
import { request, requestPaginated, toFormUrlEncoded, BeaconApiError } from './BeaconClient/core/request.js';

export {
  job, asset, nitc, operationslog, resources, team, unit, entities, tasking, notifications, geoservices,
  tags, sectors, frao, contacts, messages, suppliers, images, icems, people, users, events, aircraft,
  request, requestPaginated, toFormUrlEncoded, BeaconApiError,
};

export default {
  job, asset, nitc, operationslog, resources, team, unit, entities, tasking, notifications, geoservices,
  tags, sectors, frao, contacts, messages, suppliers, images, icems, people, users, events, aircraft,
  request, requestPaginated, toFormUrlEncoded, BeaconApiError,
};
