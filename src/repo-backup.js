const path = require('path');
const { executeCommand } = require('./commands');
const {
  removePullRequestRefs,
  stripWorkflowFilesFromMirror
} = require('./git-sanitizer');
const { retryGitHubApi } = require('./github-api-retry');

async function deleteBackupRepo(backupOctokit, repoName, config) {
  try {
    await retryGitHubApi(
      () => backupOctokit.repos.get({
        owner: config.backupOrg,
        repo: repoName
      }),
      `Checking ${config.backupOrg}/${repoName}`
    );

    console.log(`  → Deleting existing backup...`);
    await retryGitHubApi(
      () => backupOctokit.repos.delete({
        owner: config.backupOrg,
        repo: repoName
      }),
      `Deleting ${config.backupOrg}/${repoName}`
    );
    console.log(`  ✓ Deleted old backup`);
    await new Promise(resolve => setTimeout(resolve, 2000));
    return true;
  } catch (error) {
    if (error.status === 404) {
      console.log(`  ℹ No existing backup to delete`);
      return true;
    }

    if (error.status === 403) {
      console.log(`  ⚠️  Cannot delete (permission issue) - will use force push instead`);
      return 'force-push';
    }

    console.error(`  ❌ Failed to delete: ${error.message}`);
    return false;
  }
}

async function createBackupRepo(backupOctokit, repo, config) {
  console.log(`  → Creating backup repository...`);
  const { data } = await retryGitHubApi(
    () => backupOctokit.repos.createInOrg({
      org: config.backupOrg,
      name: repo.name,
      description: `[BACKUP] ${repo.description || 'No description'}`,
      private: repo.private,
      has_issues: false,
      has_wiki: false,
      has_projects: false
    }),
    `Creating ${config.backupOrg}/${repo.name}`
  );
  console.log(`  ✓ Created: ${data.html_url}`);
  return data;
}

async function getExistingBackupRepo(backupOctokit, repoName, config) {
  const { data } = await retryGitHubApi(
    () => backupOctokit.repos.get({
      owner: config.backupOrg,
      repo: repoName
    }),
    `Loading ${config.backupOrg}/${repoName}`
  );
  console.log(`  ✓ Using existing backup repo: ${data.html_url}`);
  return data;
}

function pushSanitizedMirror(clonePath, backupUrl) {
  console.log(`  → Pushing to backup...`);

  if (executeCommand(`git -C "${clonePath}" push --mirror "${backupUrl}"`)) {
    return true;
  }

  console.log(`  ⚠️  Mirror push failed`);
  console.log(`  → Trying force push with sanitized branches and tags...`);

  const pushBranches = executeCommand(`git -C "${clonePath}" push --force --all "${backupUrl}"`);
  const pushTags = executeCommand(`git -C "${clonePath}" push --force --tags "${backupUrl}"`);

  if (pushBranches || pushTags) {
    console.log(`  ⚠️  Partial backup (branches/tags only, workflow files excluded)`);
    return true;
  }

  return false;
}

async function cloneAndMirrorRepo(repo, backupOctokit, tempDir, config) {
  console.log(`\n📦 Processing: ${repo.name}`);

  try {
    const deleteResult = await deleteBackupRepo(backupOctokit, repo.name, config);

    if (deleteResult === false) {
      return false;
    }

    const useExisting = deleteResult === 'force-push';
    await (useExisting
      ? getExistingBackupRepo(backupOctokit, repo.name, config)
      : createBackupRepo(backupOctokit, repo, config));

    const clonePath = path.join(tempDir, repo.name);
    const cloneUrl = `https://${config.sourceToken}@github.com/${config.sourceOrg}/${repo.name}.git`;

    console.log(`  → Cloning source repository...`);
    if (!executeCommand(`git clone --mirror "${cloneUrl}" "${clonePath}"`)) {
      return false;
    }

    removePullRequestRefs(clonePath);

    if (!stripWorkflowFilesFromMirror(clonePath)) {
      return false;
    }

    const backupUrl = `https://${config.backupToken}@github.com/${config.backupOrg}/${repo.name}.git`;

    if (!pushSanitizedMirror(clonePath, backupUrl)) {
      if (!useExisting) {
        await deleteBackupRepo(backupOctokit, repo.name, config);
      }
      return false;
    }

    console.log(`  ✅ Successfully backed up ${repo.name}`);
    return true;
  } catch (error) {
    console.error(`  ❌ Error backing up ${repo.name}: ${error.message}`);
    return false;
  }
}

module.exports = {
  cloneAndMirrorRepo,
  deleteBackupRepo
};
