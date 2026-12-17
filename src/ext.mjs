import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const HELP = new Set(['--help', '-h']);
const ID = /^[1-9]\d{11,23}$/u;
const PERMISSIONS = new Map([
  ['FullAccess', 'FullAccess'],
  ['full-access', 'FullAccess'],
  ['always_allow', 'FullAccess'],
  ['AskOnRisk', 'AskOnRisk'],
  ['ask_risky', 'AskOnRisk'],
  ['ask_always', 'AlwaysAsk'],
]);

const APP_HELP = `doubao-ext — Doubao App native CDP backend

Usage:
  doubao-ext [--new | --resume <conversationId>] [-C <workspace>] [--json] <prompt>

Options:
  --new                     start a new conversation
  --resume, -r <id>         continue an existing conversation
  -C, --workspace, --cwd    requested workspace directory
  --permission-mode <mode>  FullAccess / AskOnRisk / AlwaysAsk (compat: always_allow)
  --timeout <seconds>       completion timeout (default 3600)
  --json, --output-format   print JSON result
  --model <name|id>         accepted for compatibility
  --effort <level>          accepted for compatibility
  --runtime local           accepted for compatibility
  --wait                    accepted for compatibility
  --mode work               accepted for compatibility
  --help, -h                show this help

Environment:
  DOUBAO_CDP_ENDPOINT       App CDP endpoint (default http://127.0.0.1:9225)
  DOUBAO_EXT_CDP_ENDPOINT   alias for DOUBAO_CDP_ENDPOINT
  DOUBAO_DATA_DIR           desktop App user-data dir (optional, for profile metadata)
  DOUBAO_EXT_DEVICE_ID      target connected App device id (optional for new chats)
  DOUBAO_EXT_APP_ID         target connected App id (optional for new chats)
  DOUBAO_EXT_DEVICE_NAME    target device label
  DOUBAO_EXT_HOME_DIR       target home_dir for task_input_json
`;

function valueAfter(argv, index, flag) {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith('-')) throw new Error(`${flag} requires a value`);
  return value;
}

export function parseExtArgs(argv) {
  const opts = {
    help: false, forceNew: false, resume: null, workspace: undefined,
    json: false, timeoutSec: 3600, permission: 'FullAccess', prompt: '',
  };
  let explicitResume = false;
  const promptParts = [];
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--') { promptParts.push(...argv.slice(i + 1)); break; }
    if (HELP.has(token)) { opts.help = true; continue; }
    if (token === '--new') { opts.forceNew = true; continue; }
    if (token === '--resume' || token === '-r' || token === '--conversation') {
      const value = valueAfter(argv, i, token);
      if (!ID.test(value)) throw new Error(`invalid conversation id: ${value}`);
      opts.resume = value; explicitResume = true; i += 1; continue;
    }
    if (token === '--mode') {
      const value = valueAfter(argv, i, token);
      if (value !== 'work') throw new Error('doubao-ext only supports work mode');
      i += 1; continue;
    }
    if (token === '--workspace' || token === '-C' || token === '--cwd') {
      opts.workspace = valueAfter(argv, i, token); i += 1; continue;
    }
    if (token === '--json') { opts.json = true; continue; }
    if (token === '--output-format') {
      const value = valueAfter(argv, i, token);
      if (value !== 'json' && value !== 'text') throw new Error('doubao-ext supports --output-format json only');
      opts.json = value === 'json'; i += 1; continue;
    }
    if (token === '--permission' || token === '--permission-mode') {
      const value = valueAfter(argv, i, token);
      const mapped = PERMISSIONS.get(value);
      if (!mapped) throw new Error('doubao-ext supports FullAccess / AskOnRisk / AlwaysAsk');
      opts.permission = mapped; i += 1; continue;
    }
    if (token === '--model' || token === '--effort') { valueAfter(argv, i, token); i += 1; continue; }
    if (token === '--timeout') {
      const value = valueAfter(argv, i, token);
      if (!/^\d+$/u.test(value) || Number(value) < 1) throw new Error(`invalid timeout: ${value}`);
      opts.timeoutSec = Number(value); i += 1; continue;
    }
    if (token === '--runtime') {
      const value = valueAfter(argv, i, token);
      if (!['local', 'cloud'].includes(value)) throw new Error(`invalid runtime: ${value}`);
      i += 1; continue;
    }
    if (token === '--wait') continue;
    if (token === '--background' || token === '--async') throw new Error('doubao-ext is synchronous; background is not supported');
    if (token.startsWith('-')) throw new Error(`unsupported option: ${token}`);
    promptParts.push(token);
  }
  if (opts.help) return opts;
  if (opts.forceNew && explicitResume) throw new Error('--new and --resume cannot be used together');
  if (opts.forceNew) opts.resume = null;
  opts.prompt = promptParts.join(' ');
  if (!opts.prompt) throw new Error('a prompt is required');
  return opts;
}

function stateFile(home) {
  return path.join(home, '.local/share/doubao_cli/ext-state.json');
}

export async function currentConversation() {
  try {
    const home = process.env.HOME || '';
    const state = JSON.parse(await fs.readFile(stateFile(home), 'utf8'));
    return ID.test(state?.currentConversationId || '') ? state.currentConversationId : null;
  } catch { return null; }
}

async function saveConversation(conversationId) {
  if (!ID.test(conversationId || '')) return;
  try {
    const home = process.env.HOME || '';
    const file = stateFile(home);
    await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    const tmp = `${file}.tmp-${process.pid}`;
    await fs.writeFile(tmp, JSON.stringify({ version: 2, backend: 'app-cdp', currentConversationId: conversationId }, null, 2) + '\n', { mode: 0o600 });
    await fs.rename(tmp, file);
  } catch {}
}

function configureBackendEnv() {
  if (!process.env.DOUBAO_CDP_ENDPOINT && process.env.DOUBAO_EXT_CDP_ENDPOINT) {
    process.env.DOUBAO_CDP_ENDPOINT = process.env.DOUBAO_EXT_CDP_ENDPOINT;
  }
}

export async function runExt(argv) {
  let opts;
  try {
    opts = parseExtArgs(argv);
  } catch (error) {
    process.stdout.write(JSON.stringify({
      platform: 'app-cdp', conversationId: null, status: 'failed', reply: null,
      error: 'invalid_arguments', message: error.message,
    }, null, 2) + '\n');
    process.exitCode = 2;
    return;
  }
  if (opts.help) {
    process.stdout.write(APP_HELP);
    return;
  }

  configureBackendEnv();
  const { withChatClient } = await import('./cdp.mjs');
  const { sendChatCompletion, AUTOMATIC_MODEL_PROTOCOL } = await import('./protocol.mjs');
  const { conversationContext } = await import('./context.mjs');
  const { waitTurn } = await import('./turns.mjs');

  const timeoutMs = Math.max(30_000, opts.timeoutSec * 1000);
  let result;
  let conversationId = opts.resume || (!opts.forceNew ? await currentConversation() : null);

  try {
    result = await withChatClient(async client => {
      let prev = {};
      let previousProjectId = '';
      let activeGoalId = null;
      if (conversationId) {
        const conv = await conversationContext(client, conversationId);
        prev = conv.agentParam || {};
        previousProjectId = conv.projectId || '';
        activeGoalId = conv.activeGoalId || null;
      }
      const envTarget = Boolean(process.env.DOUBAO_EXT_DEVICE_ID && process.env.DOUBAO_EXT_APP_ID);
      const targetDevice = envTarget ? process.env.DOUBAO_EXT_DEVICE_ID : (prev.selected_device_id || prev.local_device_id || '');
      const targetApp = envTarget ? process.env.DOUBAO_EXT_APP_ID : (prev.selected_app_id || prev.local_app_id || '');
      const selectedDevice = envTarget || Boolean(prev.selected_device_id && prev.selected_app_id);
      const workspace = opts.workspace
        || (typeof prev.workspace === 'string' && prev.workspace.startsWith('/') ? prev.workspace : null)
        || process.cwd();
      const taskContext = {
        runtime: 'local',
        projectId: previousProjectId,
        projectContext: {},
        previousAgentParam: prev,
        previousProjectId,
        activeGoalId,
        deviceId: targetDevice,
        selectedDevice,
        deviceName: process.env.DOUBAO_EXT_DEVICE_NAME || prev.device_name || os.hostname(),
        localAppId: targetApp || undefined,
        homeDir: process.env.DOUBAO_EXT_HOME_DIR || process.env.HOME || '',
      };

      let sent;
      try {
        sent = await sendChatCompletion(client, {
          conversationId: conversationId || undefined,
          message: opts.prompt,
          model: AUTOMATIC_MODEL_PROTOCOL,
          workspace,
          permission: opts.permission,
          taskContext,
          timeoutMs,
          waitForReply: true,
        });
      } catch (error) {
        if (!error.receipt?.runId) throw error;
        sent = error.receipt;
      }
      const id = sent.conversationId || conversationId;
      if (!id) throw new Error('Doubao App did not return a conversation id');
      const receipt = { conversationId: id, runId: sent.runId, localMessageId: sent.localMessageId };
      const snapshot = await waitTurn(client, id, { receipt, deadline: Date.now() + timeoutMs });
      return { conversationId: id, snapshot };
    });
  } catch (error) {
    const out = {
      platform: 'app-cdp',
      conversationId: conversationId || null,
      status: 'failed',
      reply: null,
      error: error.code || 'app_cdp_error',
      message: error.message || String(error),
    };
    if (opts.json) process.stdout.write(JSON.stringify(out, null, 2) + '\n');
    else process.stderr.write((out.message || out.error) + '\n');
    process.exitCode = 1;
    return;
  }

  const snap = result.snapshot || {};
  const replyText = snap.reply?.text ?? '';
  const ok = snap.status === 'completed';
  if (ok) await saveConversation(result.conversationId);
  if (opts.json) {
    const out = {
      platform: 'app-cdp',
      conversationId: result.conversationId,
      status: ok ? 'completed' : (snap.status || 'failed'),
      reply: ok ? { text: replyText } : (snap.reply ? { text: replyText } : null),
      ...(ok ? {} : { error: snap.status || 'app_task_failed', message: replyText || `App task ended with status ${snap.status || 'unknown'}` }),
    };
    process.stdout.write(JSON.stringify(out, null, 2) + '\n');
  } else if (ok) {
    process.stdout.write(replyText.endsWith('\n') ? replyText : `${replyText}\n`);
  } else {
    process.stderr.write(`${replyText || snap.status || 'App task failed'}\n`);
  }
  process.exitCode = ok ? 0 : 1;
}