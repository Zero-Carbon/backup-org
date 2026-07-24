#!/usr/bin/env node

/**
 * GitHub Organization Repository Backup Script
 * Clones all repos from source org and mirrors sanitized copies to backup org.
 */

const { Octokit } = require('@octokit/rest');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readConfig, validateConfig } = require('./src/config');
const { ensureBackupWriteAccess } = require('./src/permission-check');
const { cloneAndMirrorRepo } = require('./src/repo-backup');

async function listSourceRepos(sourceOctokit, sourceOrg) {
  const repos = [];

  for await (const response of sourceOctokit.paginate.iterator(
    sourceOctokit.repos.listForOrg,
    { org: sourceOrg, per_page: 100, type: 'all' }
  )) {
    repos.push(...response.data);
  }

  return repos;
}

async function main() {
  const config = readConfig();
  validateConfig(config);

  console.log(`🚀 GitHub Organization Backup`);
  console.log(`📅 Started at: ${new Date().toISOString()}`);
  console.log(`📂 Source Org: ${config.sourceOrg}`);
  console.log(`💾 Backup Org: ${config.backupOrg}`);
  console.log(`🔒 Protected repo: ${config.backupScriptRepo} (will not be deleted)\n`);

  const sourceOctokit = new Octokit({ auth: config.sourceToken });
  const backupOctokit = new Octokit({ auth: config.backupToken });

  try {
    await ensureBackupWriteAccess(backupOctokit, config);
  } catch (error) {
    console.error(`❌ Backup token validation failed: ${error.message}`);
    process.exit(1);
  }

  let repos;
  try {
    repos = await listSourceRepos(sourceOctokit, config.sourceOrg);
    console.log(`📊 Found ${repos.length} repositories to backup\n`);
  } catch (error) {
    console.error(`❌ Failed to access source organization: ${error.message}`);
    process.exit(1);
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gh-backup-'));
  let successCount = 0;
  let failedCount = 0;
  let skippedCount = 0;

  try {
    for (const repo of repos) {
      if (repo.name === config.backupScriptRepo) {
        console.log(`\n📦 ${repo.name} (backup script) - protected, skipping`);
        skippedCount++;
        continue;
      }

      if (repo.archived) {
        console.log(`\n📦 ${repo.name} (archived) - skipping`);
        skippedCount++;
        continue;
      }

      if (await cloneAndMirrorRepo(repo, backupOctokit, tempDir, config)) {
        successCount++;
      } else {
        failedCount++;
      }
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  console.log(`\n${'='.repeat(60)}`);
  console.log(`✅ Successfully backed up: ${successCount}`);
  console.log(`⏭️  Skipped: ${skippedCount}`);
  console.log(`❌ Failed: ${failedCount}`);
  console.log(`📅 Completed at: ${new Date().toISOString()}`);
  console.log(`${'='.repeat(60)}`);

  if (failedCount > 0) {
    process.exit(1);
  }
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
