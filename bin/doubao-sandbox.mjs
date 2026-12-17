#!/usr/bin/env node

import { runSandbox } from '../src/sandbox.mjs';

runSandbox(process.argv.slice(2)).catch((error) => {
  console.error(`doubao-sandbox: ${error.message}`);
  process.exitCode = 1;
});