import { main } from './cli.mjs';

const HELP = ['--help', '-h'];

export function extArguments(argv) {
  const separator = argv.indexOf('--');
  const options = separator === -1 ? argv : argv.slice(0, separator);
  if (!argv.length || options.some(token => HELP.includes(token))) {
    return ['headless', 'help', 'sessions', 'create'];
  }
  const args = [...argv];
  const modeIndex = args.indexOf('--mode');
  if (modeIndex !== -1) {
    if (args[modeIndex + 1] !== 'work') throw new Error('doubao-ext only supports work mode');
    args.splice(modeIndex, 2);
  }
  const hasRuntime = args.includes('--runtime');
  const prefix = ['--mode', 'work'];
  if (!hasRuntime) prefix.push('--runtime', 'local');
  return ['headless', 'sessions', 'create', ...prefix, ...args];
}

export async function runExt(argv) {
  await main(extArguments(argv));
}
