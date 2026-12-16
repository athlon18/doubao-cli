import test from 'node:test';
import assert from 'node:assert/strict';
import { extArguments } from '../src/ext.mjs';

test('doubao-ext creates a local Work conversation when none is saved', () => {
  assert.deepEqual(extArguments(['hello', '--wait', '--json']), [
    'headless', 'sessions', 'create', '--mode', 'work', '--runtime', 'local', 'hello', '--wait', '--json',
  ]);
});

test('doubao-ext continues the saved conversation by default', () => {
  assert.deepEqual(extArguments(['hello', '--wait'], '38459544191189762'), [
    'headless', 'sessions', 'send', '38459544191189762', '--runtime', 'local', 'hello', '--wait',
  ]);
});

test('doubao-ext --new starts a new conversation even when one is saved', () => {
  assert.deepEqual(extArguments(['--new', 'hello'], '38459544191189762'), [
    'headless', 'sessions', 'create', '--mode', 'work', '--runtime', 'local', 'hello',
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
