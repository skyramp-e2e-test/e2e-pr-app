'use strict';

// Builds and starts the docker compose stack (README: docker compose up --build)
// and checks the app container comes up from the image's entry point.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { execFileSync, spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const START_TIMEOUT_MS = 60_000;

function compose(args) {
  return execFileSync('docker', ['compose', ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function appContainerState() {
  const id = compose(['ps', '-a', '-q', 'app']).trim();
  assert.notEqual(id, '', 'docker compose has no app container');
  const [info] = JSON.parse(
    execFileSync('docker', ['inspect', id], { encoding: 'utf8' })
  );
  return { info, logs: compose(['logs', '--no-color', 'app']) };
}

test('the app container starts from src/start.js, stays running and listens on 3000', { timeout: 15 * 60_000 }, async () => {
  compose(['up', '-d', '--build']);

  // Follow the app log until the server reports it is listening, or the
  // container stops (the log stream then ends), or the start-up limit passes.
  await new Promise((resolve) => {
    const follow = spawn('docker', ['compose', 'logs', '--follow', '--no-color', 'app'], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: START_TIMEOUT_MS,
    });
    let seen = '';
    const done = () => {
      follow.kill();
      resolve();
    };
    follow.stdout.on('data', (chunk) => {
      seen += chunk;
      if (seen.includes('Server listening on http://localhost:3000')) done();
    });
    follow.on('close', done);
  });
  const state = appContainerState();

  assert.deepEqual(state.info.Config.Cmd, ['node', 'src/start.js']);
  assert.equal(state.info.State.Status, 'running');
  assert.match(state.logs, /Server listening on http:\/\/localhost:3000/);
  assert.doesNotMatch(state.logs, /Cannot find module/);
});
