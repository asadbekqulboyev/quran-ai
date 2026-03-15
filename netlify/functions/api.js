'use strict';

const serverless = require('serverless-http');
const createApp = require('../../server/createApp');

const app = createApp();

module.exports.handler = serverless(app);
