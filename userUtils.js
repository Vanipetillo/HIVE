'use strict';

const MAX_RECEIVERS = 3;

/**
 * Determines whether a Slack user profile represents a real human user.
 * Excludes: bots, app users, deleted/deactivated accounts.
 *
 * @param {Object} profile - The user object returned by users.info
 * @returns {boolean}
 */
function isRealUser(profile) {
  if (!profile) return false;
  if (profile.deleted) return false;           // deactivated / deleted
  if (profile.is_bot) return false;            // bot user
  if (profile.is_app_user) return false;       // app user (OAuth installs, etc.)
  if (profile.id === 'USLACKBOT') return false; // built-in Slackbot
  return true;
}

/**
 * Extracts all <@UID> mentions from a Slack message text.
 *
 * @param {string} text
 * @returns {string[]} Array of unique user IDs
 */
function extractMentions(text = '') {
  const matches = text.matchAll(/<@([A-Z0-9]+)(?:\|[^>]*)?>/g);
  const ids = [...matches].map((m) => m[1]);
  return [...new Set(ids)];
}

/**
 * Fetches each mentioned user ID and filters to real users only.
 * Then applies the MAX_RECEIVERS cap.
 *
 * @param {string[]} userIds
 * @param {Object} client - Slack WebClient
 * @param {Object} logger
 * @returns {Promise<string[]>} Validated receiver IDs (max 3)
 */
async function resolveRealReceivers(userIds, client, logger) {
  if (!userIds.length) return [];

  const results = await Promise.allSettled(
    userIds.map((id) => client.users.info({ user: id }))
  );

  const realUsers = [];

  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    if (result.status === 'rejected') {
      logger.warn(`Could not fetch user ${userIds[i]}:`, result.reason?.message);
      continue;
    }
    const user = result.value?.user;
    if (isRealUser(user)) {
      realUsers.push(user.id);
    } else {
      logger.debug(`Skipping non-real user ${userIds[i]}`);
    }
  }

  // Apply cap after filtering — take up to MAX_RECEIVERS
  return realUsers.slice(0, MAX_RECEIVERS);
}

module.exports = { extractMentions, resolveRealReceivers, isRealUser, MAX_RECEIVERS };
