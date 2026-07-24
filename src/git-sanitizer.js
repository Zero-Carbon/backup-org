const fs = require('fs');
const path = require('path');
const { executeCommand, getCommandOutput } = require('./commands');

const EXCLUDED_WORKFLOW_PATH = '.github/workflows';

function removePackedPullRefs(clonePath) {
  const packedRefsPath = path.join(clonePath, 'packed-refs');

  if (!fs.existsSync(packedRefsPath)) {
    return;
  }

  try {
    const packedRefs = fs.readFileSync(packedRefsPath, 'utf8');
    const lines = packedRefs.split('\n');
    const filteredLines = lines.filter(line => !line.includes('refs/pull/'));
    const removedCount = lines.length - filteredLines.length;

    if (removedCount > 0) {
      fs.writeFileSync(packedRefsPath, filteredLines.join('\n'));
      console.log(`  ✓ Removed ${removedCount} PR refs from packed-refs`);
    } else {
      console.log(`  ℹ No PR refs found in packed-refs`);
    }
  } catch (error) {
    console.log(`  ⚠️  Could not clean packed-refs: ${error.message}`);
  }
}

function removePullRequestRefs(clonePath) {
  console.log(`  → Removing PR refs...`);
  removePackedPullRefs(clonePath);

  const refsPullPath = path.join(clonePath, 'refs', 'pull');

  if (!fs.existsSync(refsPullPath)) {
    return;
  }

  try {
    fs.rmSync(refsPullPath, { recursive: true, force: true });
    console.log(`  ✓ Removed refs/pull directory`);
  } catch (error) {
    console.log(`  ⚠️  Could not remove refs/pull: ${error.message}`);
  }
}

function deleteOriginalRewriteRefs(clonePath) {
  const refs = getCommandOutput(
    `git -C "${clonePath}" for-each-ref --format="%(refname)" refs/original`
  );

  if (!refs) {
    return;
  }

  refs.split('\n').filter(Boolean).forEach(ref => {
    executeCommand(`git -C "${clonePath}" update-ref -d "${ref}"`);
  });
}

function stripWorkflowFilesFromMirror(clonePath) {
  const touchedWorkflowFiles = getCommandOutput(
    `git -C "${clonePath}" log --all --format=%H -n 1 -- "${EXCLUDED_WORKFLOW_PATH}"`
  );

  if (!touchedWorkflowFiles) {
    console.log(`  ℹ No workflow files found to exclude`);
    return true;
  }

  console.log(`  → Excluding ${EXCLUDED_WORKFLOW_PATH} from backup mirror...`);

  const stripSucceeded = executeCommand(
    `git -C "${clonePath}" filter-branch --force --index-filter ` +
      `'git rm -r --cached --ignore-unmatch ${EXCLUDED_WORKFLOW_PATH}' ` +
      `--prune-empty --tag-name-filter cat -- --all`,
    process.cwd(),
    { env: { FILTER_BRANCH_SQUELCH_WARNING: '1' } }
  );

  if (!stripSucceeded) {
    return false;
  }

  deleteOriginalRewriteRefs(clonePath);
  console.log(`  ✓ Excluded workflow files from backup history`);
  return true;
}

module.exports = {
  removePullRequestRefs,
  stripWorkflowFilesFromMirror
};
