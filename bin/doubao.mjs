#!/usr/bin/env node

import { main } from '../src/cli.mjs';
import { runExt } from '../src/ext.mjs';

const args = process.argv.slice(2);
const task = args[0] === 'ext' ? runExt(args.slice(1))
  : args[0] === 'headless' && args[1] === 'ext' ? runExt(args.slice(2))
  : main(args);

task.catch((error) => {
  console.error(`doubao: ${error.message}`);
  process.exitCode = 1;
});
