import assert from 'node:assert/strict';
import test from 'node:test';
import { getRenderProfile } from '../src/render-quality.js';

test('low-power devices receive a capped profile to protect frame time and memory', () => {
  const profile = getRenderProfile({
    viewportWidth: 390,
    devicePixelRatio: 3,
    hardwareConcurrency: 4,
    deviceMemory: 4,
  });

  assert.equal(profile.tier, 'low');
  assert.equal(profile.targetFps, 30);
  assert.equal(profile.pixelRatio, 1);
  assert.equal(profile.shadowMapSize, 512);
  assert.equal(profile.shadows, false);
  assert.equal(profile.antialias, false);
  assert.equal(profile.textureSize, 256);
});

test('capable mobile devices keep a balanced profile', () => {
  const profile = getRenderProfile({
    viewportWidth: 390,
    devicePixelRatio: 3,
    hardwareConcurrency: 8,
    deviceMemory: 8,
  });

  assert.equal(profile.tier, 'balanced');
  assert.equal(profile.targetFps, 60);
  assert.equal(profile.pixelRatio, 1.25);
  assert.equal(profile.shadowMapSize, 1024);
  assert.equal(profile.shadows, true);
});

test('desktop devices retain the full-quality rendering profile', () => {
  const profile = getRenderProfile({
    viewportWidth: 1366,
    devicePixelRatio: 2,
    hardwareConcurrency: 12,
    deviceMemory: 16,
  });

  assert.equal(profile.tier, 'high');
  assert.equal(profile.pixelRatio, 1.7);
  assert.equal(profile.shadowMapSize, 2048);
  assert.equal(profile.textureSize, 512);
});
