const DEFAULT_BACKUP_SCRIPT_REPO = 'github-org-backup';

function readConfig(env = process.env) {
  return {
    sourceOrg: env.SOURCE_ORG,
    backupOrg: env.BACKUP_ORG,
    sourceToken: env.SOURCE_TOKEN,
    backupToken: env.BACKUP_TOKEN,
    backupScriptRepo: env.BACKUP_SCRIPT_REPO || DEFAULT_BACKUP_SCRIPT_REPO
  };
}

function validateConfig(config) {
  const missing = [];

  if (!config.sourceOrg) missing.push('SOURCE_ORG');
  if (!config.backupOrg) missing.push('BACKUP_ORG');
  if (!config.sourceToken) missing.push('SOURCE_TOKEN');
  if (!config.backupToken) missing.push('BACKUP_TOKEN');

  if (missing.length > 0) {
    console.error(`❌ Missing required environment variables: ${missing.join(', ')}`);
    process.exit(1);
  }
}

module.exports = {
  readConfig,
  validateConfig
};
