const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);
const RETRYABLE_MESSAGES = [
  "aborted",
  "econnreset",
  "etimedout",
  "other side closed",
  "socket hang up",
  "timeout"
];

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function isRetryableGitHubError(error) {
  if (RETRYABLE_STATUS_CODES.has(error?.status)) return true;
  const message = String(error?.message || "").toLowerCase();
  return RETRYABLE_MESSAGES.some(pattern => message.includes(pattern));
}

async function retryGitHubApi(action, label, options = {}) {
  const retries = options.retries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 500;

  for (let attempt = 1; attempt <= retries + 1; attempt++) {
    try {
      return await action();
    } catch (error) {
      if (!isRetryableGitHubError(error) || attempt > retries) throw error;

      const delayMs = baseDelayMs * attempt;
      console.log(`  ⚠️  ${label} failed transiently (${error.message}); retrying in ${delayMs}ms`);
      await sleep(delayMs);
    }
  }
}

module.exports = {
  isRetryableGitHubError,
  retryGitHubApi
};
