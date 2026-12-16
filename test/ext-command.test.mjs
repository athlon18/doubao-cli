import test from 'node:test';
import assert from 'node:assert/strict';
import { extArguments } from '../src/ext.mjs';

test('doubao-ext becomes a local Work sessions create turn', () => {
  assert.deepEqual(extArguments(['hello', '--wait', '--json']), [
    'headless', 'sessions', 'create', '--mode', 'work', '--runtime', 'local', 'hello', '--wait', '--json',
  ]);
});

test('doubao-ext keeps an explicit cloud runtime', () => {
  assert.deepEqual(extArguments(['hello', '--runtime', 'cloud']), [
    'headless', 'sessions', 'create', '--mode', 'work', 'hello', '--runtime', 'cloud',
  ]);
});

test('doubao-ext rejects non-work modes', () => {
  assert.throws(() => extArguments(['hello', '--mode', 'chat']), /only supports work mode/u);
});

test('doubao-ext help maps to the sessions create help', () => {
  assert.deepEqual(extArguments(['--help']), ['headless', 'help', 'sessions', 'create']);
});
