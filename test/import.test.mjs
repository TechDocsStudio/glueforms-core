import { test } from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../dist/index.js';
test('ESM import needs no browser globals', () => { assert.equal(typeof window, 'undefined'); assert.equal(typeof init, 'function'); });
