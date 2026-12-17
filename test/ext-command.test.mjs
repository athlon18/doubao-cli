import test from 'node:test';
import assert from 'node:assert/strict';
import { extArguments } from '../src/ext.mjs';

function valueOf(argv, flag) {
  const index = argv.indexOf(flag);
  return index === -1 ? undefined : argv[index + 1];
}

test('doubao-ext creates a local Work task conversation with safe defaults', () => {
  const args = extArguments(['hello']);
  assert.deepEqual(args.slice(0, 4), ['headless', 'sessions', 'create', '--mode']);
  assert.equal(args[4], 'work');
  assert.equal(valueOf(args, '--runtime'), 'local');
  assert.equal(valueOf(args, '--permission'), 'FullAccess');
  assert.equal(valueOf(args, '--model'), '豆包 2.1 Lite');
  assert.ok(args.includes('hello'));
  assert.ok(args.includes('--wait'));
});

test('doubao-ext continues the saved conversation by default', () => {
  const args = extArguments(['hello'], '38459544191189762');
  assert.deepEqual(args.slice(0, 4), ['headless', 'sessions', 'send', '38459544191189762']);
  assert.equal(valueOf(args, '--runtime'), 'local');
  assert.equal(valueOf(args, '--permission'), 'FullAccess');
  assert.equal(valueOf(args, '--model'), '豆包 2.1 Lite');
  assert.ok(args.includes('hello'));
  assert.ok(args.includes('--wait'));
});

test('doubao-ext --resume targets an explicit conversation with the verified model by default', () => {
  const args = extArguments(['--resume', '38460954987225858', 'hello', '--json']);
  assert.deepEqual(args.slice(0, 4), ['headless', 'sessions', 'send', '38460954987225858']);
  assert.equal(valueOf(args, '--model'), '豆包 2.1 Lite');
  assert.ok(args.includes('--json'));
  assert.ok(args.includes('--wait'));
});

test('doubao-ext --new starts a new conversation even when one is saved', () => {
  const args = extArguments(['--new', 'hello'], '38459544191189762');
  assert.deepEqual(args.slice(0, 3), ['headless', 'sessions', 'create']);
  assert.equal(valueOf(args, '--model'), '豆包 2.1 Lite');
  assert.ok(!args.includes('--new'));
  assert.ok(args.includes('--wait'));
});

test('doubao-ext keeps an explicit cloud runtime', () => {
  const args = extArguments(['hello', '--runtime', 'cloud']);
  assert.equal(valueOf(args, '--runtime'), 'cloud');
  assert.equal(args.filter(token => token === '--runtime').length, 1);
});

test('doubao-ext accepts desktop CLI compatibility flags', () => {
  const args = extArguments(['-C', '/tmp/work', '--output-format', 'json', '--permission-mode', 'always_allow', 'hello']);
  assert.equal(valueOf(args, '--workspace'), '/tmp/work');
  assert.ok(args.includes('--json'));
  assert.equal(valueOf(args, '--permission'), 'FullAccess');
  assert.ok(!args.includes('-C'));
  assert.ok(!args.includes('--output-format'));
  assert.ok(!args.includes('--permission-mode'));
});

test('doubao-ext --background skips the implicit wait', () => {
  const args = extArguments(['--new', '--background', 'hello']);
  assert.ok(args.includes('hello'));
  assert.ok(!args.includes('--background'));
  assert.ok(!args.includes('--wait'));
});

test('doubao-ext rejects non-work modes and invalid conversation ids', () => {
  assert.throws(() => extArguments(['hello', '--mode', 'chat']), /only supports work mode/u);
  assert.throws(() => extArguments(['--resume', 'not-an-id', 'hello']), /invalid conversation id/u);
});

test('doubao-ext help maps to the sessions create help', () => {
  assert.deepEqual(extArguments(['--help']), ['headless', 'help', 'sessions', 'create']);
});
