import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'bin', 'doubao.mjs');
const DEFAULT_WORKSPACE = '/home/cliworker/work';
const ID = /^[1-9]\d{11,23}$/u;

function newDevicePair() {
  const id = () => {
    const value = BigInt('0x' + randomBytes(8).toString('hex')) & ((1n << 53n) - 1n);
    return (value || 1n).toString();
  };
  return { web_id: id(), device_id: id() };
}

function configRoot() {
  if (process.env.DOUBAO_CLI_CONFIG_DIR) return path.resolve(process.env.DOUBAO_CLI_CONFIG_DIR);
  if (process.env.XDG_CONFIG_HOME) return path.join(process.env.XDG_CONFIG_HOME, 'doubao-cli');
  return path.join(os.homedir(), '.config', 'doubao-cli');
}

/**
 * Bind this container to one stable-but-unique headless device identity.
 * The account cookies are shared from the seed login; the device identity is
 * never shared, otherwise the cloud routes local tool calls to the original
 * host's device service.
 */
export function bindDeviceIdentity({ configDir = configRoot(), binding = path.join(os.homedir(), '.jw', 'sandbox-device.json') } = {}) {
  const sessionFile = path.join(configDir, 'headless', 'session.json');
  let session;
  try {
    session = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));
  } catch (error) {
    throw new Error(`headless login seed missing or invalid: ${sessionFile} (${error.message})`);
  }
  let marker = null;
  try { marker = JSON.parse(fs.readFileSync(binding, 'utf8')); } catch {}
  const expectedHost = os.hostname();
  const fingerprintDevice = session?.fingerprint?.query?.device_id;
  const currentDevice = session?.device?.device_id;
  const reusable = marker?.hostname === expectedHost
    && marker?.device_id && ID.test(String(marker.device_id))
    && currentDevice === marker.device_id
    && fingerprintDevice === marker.device_id
    && session?.device?.web_id === marker.web_id
    && session?.fingerprint?.query?.web_id === marker.web_id;
  if (reusable) return { device_id: marker.device_id, web_id: marker.web_id, changed: false };

  const device = newDevicePair();
  session.device = device;
  session.fingerprint = session.fingerprint && typeof session.fingerprint === 'object' ? session.fingerprint : {};
  session.fingerprint.query = session.fingerprint.query && typeof session.fingerprint.query === 'object' ? session.fingerprint.query : {};
  session.fingerprint.query.device_id = device.device_id;
  session.fingerprint.query.web_id = device.web_id;

  fs.mkdirSync(path.dirname(sessionFile), { recursive: true, mode: 0o700 });
  const tmp = `${sessionFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(session), { mode: 0o600 });
  fs.renameSync(tmp, sessionFile);
  fs.mkdirSync(path.dirname(binding), { recursive: true, mode: 0o700 });
  fs.writeFileSync(binding, JSON.stringify({ version: 1, hostname: expectedHost, ...device }, null, 2) + '\n', { mode: 0o600 });
  return { ...device, changed: true };
}

export function parseSandboxArgs(argv) {
  const opts = { forceNew: false, resume: null, timeoutSec: null, json: false, model: null, effort: null, promptParts: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--') { opts.promptParts.push(...argv.slice(i + 1)); break; }
    if (token === '--help' || token === '-h') return { help: true };
    if (token === '--new') { opts.forceNew = true; continue; }
    if (token === '--resume' || token === '-r') {
      const value = argv[++i];
      if (!ID.test(value || '')) throw new Error('invalid conversation id');
      opts.resume = value; continue;
    }
    if (token === '--timeout') {
      const value = argv[++i];
      if (!/^\d+$/u.test(value || '') || Number(value) < 1) throw new Error('invalid timeout');
      opts.timeoutSec = Number(value); continue;
    }
    if (token === '--json') { opts.json = true; continue; }
    if (token === '--model' || token === '--effort') {
      const value = argv[++i];
      if (!value || value.startsWith('-')) throw new Error(`${token} requires a value`);
      if (token === '--model') opts.model = value; else opts.effort = value;
      continue;
    }
    if (token === '--workspace' || token === '-C' || token === '--cwd' || token === '--runtime' || token === '--permission' || token === '--permission-mode') {
      throw new Error(`${token} is locked by doubao-sandbox; only the sandbox workspace and local runtime are allowed`);
    }
    if (token.startsWith('-')) throw new Error(`unsupported option: ${token}`);
    opts.promptParts.push(token);
  }
  if (opts.forceNew && opts.resume) throw new Error('--new and --resume cannot be used together');
  opts.prompt = opts.promptParts.join(' ').trim();
  if (!opts.prompt) throw new Error('a prompt is required');
  return opts;
}

export function sandboxArgs(opts, workspace, conversationId = null) {
  const common = [
    '--platform', 'headless',
    '--runtime', 'local',
    '--workspace', workspace,
    '--permission', 'FullAccess',
    '--mode', 'work',
    '--wait',
    ...(opts.timeoutSec ? ['--timeout', String(opts.timeoutSec)] : []),
    ...(opts.model ? ['--model', opts.model] : []),
    ...(opts.effort ? ['--reasoning', opts.effort] : []),
    ...(opts.json ? ['--json'] : []),
  ];
  return conversationId
    ? ['sessions', 'send', conversationId, ...common, '--', opts.prompt]
    : ['sessions', 'create', ...common, '--', opts.prompt];
}

const HELP = `doubao-sandbox — locked local-workspace Doubao CLI

Usage:
  doubao-sandbox [--new | --resume <conversationId>] [--timeout <sec>] [--json] <prompt>

Locks:
  runtime: local only (never cloud or another device)
  workspace: ${DEFAULT_WORKSPACE} (or JW_SANDBOX_WORKSPACE fixed by container config)
  permission: FullAccess inside the container
  device identity: unique per container, bound on first run
`;

export async function runSandbox(argv) {
  let opts;
  try { opts = parseSandboxArgs(argv); }
  catch (error) { console.error(`doubao-sandbox: ${error.message}`); process.exitCode = 2; return; }
  if (opts.help) { process.stdout.write(HELP); return; }
  const workspace = path.resolve(process.env.JW_SANDBOX_WORKSPACE || DEFAULT_WORKSPACE);
  fs.mkdirSync(workspace, { recursive: true });
  if (!fs.statSync(workspace).isDirectory()) throw new Error(`workspace is not a directory: ${workspace}`);
  const binding = bindDeviceIdentity();
  if (process.env.JW_SANDBOX_DEBUG) console.error(`[doubao-sandbox] device=${binding.device_id} workspace=${workspace}`);
  const args = sandboxArgs(opts, workspace, opts.resume);
  const child = spawn(process.execPath, [CLI, ...args], {
    cwd: workspace,
    env: {
      ...process.env,
      DOUBAO_EXT_AUTO_CONFIRM: '1',
      JW_SANDBOX_WORKSPACE: workspace,
    },
    stdio: 'inherit',
  });
  await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (signal) process.kill(process.pid, signal);
      else process.exitCode = code ?? 1;
      resolve();
    });
  });
}