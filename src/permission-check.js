function canWriteRepo(repo) {
  const permissions = repo.permissions || {};
  return permissions.admin || permissions.maintain || permissions.push;
}

async function ensureBackupWriteAccess(backupOctokit, config) {
  let repos;

  try {
    const response = await backupOctokit.repos.listForOrg({
      org: config.backupOrg,
      per_page: 1,
      type: 'all'
    });
    repos = response.data;
  } catch (error) {
    throw new Error(`BACKUP_TOKEN cannot list ${config.backupOrg}: ${error.message}`);
  }

  if (repos.length === 0) {
    console.log(`ℹ No backup repos found; skipping sample write-permission check`);
    return;
  }

  const sampleRepo = repos[0];

  if (canWriteRepo(sampleRepo)) {
    return;
  }

  throw new Error(
    `BACKUP_TOKEN can read ${config.backupOrg}/${sampleRepo.name}, but cannot write. ` +
      `Replace BACKUP_ORG_TOKEN with a token or GitHub App installation that has ` +
      `contents write access to ${config.backupOrg}.`
  );
}

module.exports = {
  ensureBackupWriteAccess
};
