import fs from 'node:fs/promises';
import { main } from './cli.mjs';
import { headlessProfilePaths, validateHeadlessProfileName } from './headless-state.mjs';

const HELP = ['--help', '-h'];
const ID = /^[1-9]\d{11,23}$/u;

function optionIndex(argv, flag) {
  const separator = argv.indexOf('--');
  const end = separator === -1 ? argv.length : separator;
  const index = argv.slice(0, end).indexOf(flag);
  return index === -1 ? null : index;
}

function optionValue(argv, flag) {
  const index = optionIndex(argv, flag);
  return index === null ? undefined : argv[index + 1];
}

function takeOption(args, flags) {
  for (const flag of flags) {
    const index = optionIndex(args, flag);
    if (index !== null) {
      const value = args[index + 1];
      if (value === undefined || value.startsWith('-')) throw new Error(`${flag} requires a value`);
      args.splice(index, 2);
      return value;
    }
  }
  return undefined;
}

/** Translate doubao-ext arguments into the existing Headless session commands. */
export function extArguments(argv, conversationId = null) {
  const options = argv.slice(0, optionIndex(argv, '--') ?? argv.length);
  if (!argv.length || options.some(token => HELP.includes(token))) {
    return ['headless', 'help', 'sessions', 'create'];
  }
  const args = [...argv];

  const resume = takeOption(args, ['--resume', '-r', '--conversation']);
  if (resume !== undefined && !ID.test(resume)) throw new Error(`invalid conversation id: ${resume}`);
  const newIndex = optionIndex(args, '--new');
  const forceNew = newIndex !== null;
  if (forceNew) args.splice(newIndex, 1);
  if (forceNew && resume) throw new Error('--new and --resume cannot be used together');

  const modeIndex = optionIndex(args, '--mode');
  if (modeIndex !== null) {
    if (args[modeIndex + 1] !== 'work') throw new Error('doubao-ext only supports work mode');
    args.splice(modeIndex, 2);
  }

  // Accept the desktop CLI's common non-interactive aliases too.
  const cwd = takeOption(args, ['-C', '--cwd']);
  if (cwd !== undefined && optionIndex(args, '--workspace') === null) args.push('--workspace', cwd);
  const outputFormat = takeOption(args, ['--output-format']);
  if (outputFormat !== undefined && outputFormat !== 'json') throw new Error('doubao-ext supports --output-format json only');
  if (outputFormat === 'json' && optionIndex(args, '--json') === null) args.push('--json');
  const permissionMode = takeOption(args, ['--permission-mode']);
  if (permissionMode !== undefined && optionIndex(args, '--permission') === null) {
    if (permissionMode !== 'always_allow' && permissionMode !== 'full-access' && permissionMode !== 'FullAccess') {
      throw new Error('doubao-ext supports --permission-mode always_allow only');
    }
    args.push('--permission', 'FullAccess');
  }
  if (optionIndex(args, '--permission') === null) args.push('--permission', 'FullAccess');
  const creatingNew = !resume && (forceNew || !conversationId);
  if (creatingNew && optionIndex(args, '--model') === null) args.push('--model', '豆包 2.1 Lite');
  const background = optionIndex(args, '--background') !== null || optionIndex(args, '--async') !== null;
  for (const flag of ['--background', '--async']) {
    const index = optionIndex(args, flag);
    if (index !== null) args.splice(index, 1);
  }
  if (!background && optionIndex(args, '--wait') === null && optionIndex(args, '--no-wait') === null) args.push('--wait');

  const prefix = [];
  if (optionIndex(args, '--runtime') === null) prefix.push('--runtime', 'local');
  const targetConversation = resume || (forceNew ? null : conversationId);
  if (targetConversation) {
    return ['headless', 'sessions', 'send', targetConversation, ...prefix, ...args];
  }
  return ['headless', 'sessions', 'create', '--mode', 'work', ...prefix, ...args];
}

/** Read the saved Headless conversation for this profile and account. */
export async function currentConversation(argv) {
  try {
    const profile = validateHeadlessProfileName(optionValue(argv, '--profile') || 'default');
    const files = headlessProfilePaths({ profile });
    const [state, session] = await Promise.all([
      fs.readFile(files.state, 'utf8').then(JSON.parse),
      fs.readFile(files.credentials, 'utf8').then(JSON.parse),
    ]);
    if (state?.accountId !== session?.accountId) return null;
    return ID.test(state?.currentConversationId || '') ? state.currentConversationId : null;
  } catch {
    return null;
  }
}

export async function runExt(argv) {
  // doubao-ext is the non-interactive local-runtime command: it runs with the
  // same FullAccess default as the mobile Office "allow all" device selector.
  // Keep an explicit opt-out for callers that want the per-operation prompt.
  if (!argv.includes('--ask')) process.env.DOUBAO_EXT_AUTO_CONFIRM = '1';
  const args = argv.filter(token => token !== '--ask');
  await main(extArguments(args, await currentConversation(args)));
}
