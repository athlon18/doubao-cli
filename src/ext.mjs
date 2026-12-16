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

export function extArguments(argv, conversationId = null) {
  const options = argv.slice(0, optionIndex(argv, '--') ?? argv.length);
  if (!argv.length || options.some(token => HELP.includes(token))) {
    return ['headless', 'help', 'sessions', 'create'];
  }
  const args = [...argv];
  const modeIndex = optionIndex(args, '--mode');
  if (modeIndex !== null) {
    if (args[modeIndex + 1] !== 'work') throw new Error('doubao-ext only supports work mode');
    args.splice(modeIndex, 2);
  }
  const newIndex = optionIndex(args, '--new');
  const forceNew = newIndex !== null;
  if (forceNew) args.splice(newIndex, 1);
  const prefix = [];
  if (optionIndex(args, '--runtime') === null) prefix.push('--runtime', 'local');
  if (conversationId && !forceNew) {
    return ['headless', 'sessions', 'send', conversationId, ...prefix, ...args];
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
  await main(extArguments(argv, await currentConversation(argv)));
}
