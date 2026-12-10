'use strict';

const { createApp } = require('./app');

// Starts the app on a free port with the given pool, runs fn(base), then stops it.
async function withServer(pool, fn) {
  const server = createApp({ pool, signingSecret: 'test-only' }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

module.exports = { withServer };
