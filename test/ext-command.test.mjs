import test from 'node:test';
import assert from 'node:assert/strict';
import { parseExtArgs, acpModeForPermission } from '../src/ext.mjs';
import { conversationExt, AUTOMATIC_MODEL_PROTOCOL } from '../src/protocol.mjs';

test('parseExtArgs accepts a work prompt and workspace', () => {
  const opts = parseExtArgs(['hello', '--workspace', '/tmp/work']);
  assert.equal(opts.prompt, 'hello');
  assert.equal(opts.workspace, '/tmp/work');
  assert.equal(opts.permission, 'FullAccess');
  assert.equal(opts.json, false);
  assert.equal(opts.timeoutSec, 3600);
});

test('parseExtArgs handles resume and json output', () => {
  const opts = parseExtArgs(['--resume', '38460954987225858', 'hello', '--json']);
  assert.equal(opts.resume, '38460954987225858');
  assert.equal(opts.prompt, 'hello');
  assert.equal(opts.json, true);
});

test('parseExtArgs handles compatibility flags', () => {
  const opts = parseExtArgs(['-C', '/tmp/work', '--output-format', 'json', '--permission-mode', 'always_allow',
    '--timeout', '120', '--runtime', 'local', '--model', 'auto', '--effort', 'high', 'hello']);
  assert.equal(opts.workspace, '/tmp/work');
  assert.equal(opts.json, true);
  assert.equal(opts.permission, 'FullAccess');
  assert.equal(opts.timeoutSec, 120);
  assert.equal(opts.prompt, 'hello');
});

test('parseExtArgs rejects conflicting or invalid arguments', () => {
  assert.throws(() => parseExtArgs(['--new', '--resume', '38460954987225858', 'hello']), /cannot be used together/u);
  assert.throws(() => parseExtArgs(['hello', '--mode', 'chat']), /only supports work mode/u);
  assert.throws(() => parseExtArgs(['--resume', 'not-an-id', 'hello']), /invalid conversation id/u);
  assert.throws(() => parseExtArgs(['--timeout', '0', 'hello']), /invalid timeout/u);
});

test('parseExtArgs help exits without requiring a prompt', () => {
  assert.equal(parseExtArgs(['--help']).help, true);
});

test('conversationExt routes to selected device while keeping sender local device', () => {
  const ext = conversationExt(AUTOMATIC_MODEL_PROTOCOL, 'local-message', '/workspace', {
    existingConversation: true,
    deviceId: 'sender-local-device',
    taskContext: {
      runtime: 'local',
      selectedDevice: true,
      deviceId: 'target-device-id',
      deviceName: 'target-device',
      localAppId: '123456',
      homeDir: '/home/target',
      previousAgentParam: {},
      projectContext: {},
    },
  });
  const gtp = JSON.parse(ext.general_task_param);
  assert.equal(gtp.agent_task_param.local_device_id, 'sender-local-device');
  assert.equal(gtp.agent_task_param.selected_device_id, 'target-device-id');
  assert.equal(gtp.agent_task_param.selected_app_id, '123456');
  assert.equal(gtp.server_do_compare, true);
  assert.equal(gtp.agent_task_param_change, undefined);
  assert.equal(gtp.need_modify_conversation, undefined);
  const input = JSON.parse(gtp.task_input_json);
  assert.equal(input.home_dir, '/home/target');
  assert.deepEqual(input.selected_device, { app_id: 123456, device_id: 'target-device-id', device_class: 2 });
});

test('conversationExt keeps local desktop path unchanged without a selected device', () => {
  const ext = conversationExt(AUTOMATIC_MODEL_PROTOCOL, 'local-message', '/workspace', {
    deviceId: 'sender-local-device',
  });
  const gtp = JSON.parse(ext.general_task_param);
  assert.equal(gtp.agent_task_param.local_device_id, 'sender-local-device');
  assert.equal(gtp.agent_task_param.selected_device_id, undefined);
  assert.equal(gtp.server_do_compare, undefined);
  const input = JSON.parse(gtp.task_input_json);
  assert.equal(input.selected_device, undefined);
});
test('acpModeForPermission maps ext permissions to native ACP modes', () => {
  assert.equal(acpModeForPermission('FullAccess'), 'bypass_permissions');
  assert.equal(acpModeForPermission('AskOnRisk'), 'auto');
  assert.equal(acpModeForPermission('AlwaysAsk'), 'default');
});

test('parseExtArgs supports cloud runtime flags and management commands', () => {
  const opts = parseExtArgs(['--runtime', 'cloud', '--new', '--json', '--device', '2108185145512795', '--app', '1072024', '--chat', 'hello']);
  assert.equal(opts.runtime, 'cloud');
  assert.equal(opts.forceNew, true);
  assert.equal(opts.json, true);
  assert.equal(opts.device, '2108185145512795');
  assert.equal(opts.app, 1072024);
  assert.equal(opts.chat, true);
  assert.equal(opts.prompt, 'hello');

  const list = parseExtArgs(['--runtime', 'cloud', '--list-devices', '--json']);
  assert.equal(list.listDevices, true);
  assert.equal(list.prompt, '');
  const sessions = parseExtArgs(['--runtime', 'cloud', '--list-sessions']);
  assert.equal(sessions.listSessions, true);
  assert.throws(() => parseExtArgs(['--list-devices']), /require --runtime cloud/u);
});
