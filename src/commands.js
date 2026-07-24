const { execSync } = require('child_process');

function buildExecOptions(cwd, options) {
  return {
    cwd,
    stdio: 'pipe',
    encoding: 'utf8',
    env: { ...process.env, ...(options.env || {}) }
  };
}

function executeCommand(command, cwd = process.cwd(), options = {}) {
  try {
    execSync(command, buildExecOptions(cwd, options));
    return true;
  } catch (error) {
    console.error(`  ❌ Command failed: ${error.message}`);
    return false;
  }
}

function getCommandOutput(command, cwd = process.cwd(), options = {}) {
  try {
    return execSync(command, buildExecOptions(cwd, options)).trim();
  } catch {
    return '';
  }
}

module.exports = {
  executeCommand,
  getCommandOutput
};
