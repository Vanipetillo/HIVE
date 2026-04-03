'use strict';

const { extractMentions, resolveRealReceivers } = require('../utils/userUtils');
const { buildReactionDedupeKey, createBuzzEvent } = require('../utils/buzzUtils');

const BUZZ_REACTION = 'bee'; // Slack reaction names strip the emoji — 🐝 = 'bee'

/**
 * Handler for path B: Buzz triggered by 🐝 reaction added to a message.
 *
 * Rules applied:
 *  1. Ignore if reaction is not 🐝 (Slack name: 'bee')
 *  2. Fetch the reacted-to message to get its text
 *  3. Extract @mentions from that message text
 *  4. Filter to real users only
 *  5. Cap at 3 receivers (after filtering)
 *  6. Create one BuzzEvent per receiver
 *     - giver = the user who added the reaction (not the message author)
 *     - receiver = tagged real users in the message
 *
 * Note: if the original message has no @mentions, the buzz is ignored.
 * The giver cannot double-buzz the same message+receivers (dedupe key covers this).
 */
async function handleReactionEvent({ event, client, logger }) {
  // Rule 1: only process 🐝 reactions
  if (event.reaction !== BUZZ_REACTION) return;

  const { user: giverUserId, item, event_ts } = event;

  // We only handle reactions on messages (not files or file_comments)
  if (item.type !== 'message') {
    logger.debug(`Reaction on non-message item type '${item.type}' — skipping`);
    return;
  }

  logger.info(`Buzz reaction detected by ${giverUserId} on ${item.channel}/${item.ts}`);

  // Rule 2: fetch the original message to get its text
  let messageText = '';
  try {
    const result = await client.conversations.history({
      channel: item.channel,
      latest: item.ts,
      oldest: item.ts,
      inclusive: true,
      limit: 1,
    });
    messageText = result.messages?.[0]?.text || '';
  } catch (err) {
    logger.error(`Failed to fetch message ${item.channel}/${item.ts}:`, err.message);
    return;
  }

  // Rule 3: extract @mentions from the original message
  const mentionedIds = extractMentions(messageText);
  if (!mentionedIds.length) {
    logger.info('Reacted message has no @mentions — ignoring buzz');
    return;
  }

  // Rule 4 + 5: filter to real users, cap at 3
  const receivers = await resolveRealReceivers(mentionedIds, client, logger);
  if (!receivers.length) {
    logger.info('No real user receivers after filtering — ignoring buzz');
    return;
  }

  // Rule 6: one BuzzEvent per receiver
  for (const receiverId of receivers) {
    const dedupeKey = buildReactionDedupeKey({
      channelId: item.channel,
      messageTs: item.ts,
      giverUserId,
      receiverUserId: receiverId,
    });

    const inserted = await createBuzzEvent({
      source_type: 'reaction',
      giver_user_id: giverUserId,
      receiver_user_id: receiverId,
      channel_id: item.channel,
      message_ts: item.ts,
      event_ts,
      dedupe_key: dedupeKey,
      raw_text_snapshot: messageText.slice(0, 500),
    });

    if (inserted) {
      logger.info(`BuzzEvent created: ${dedupeKey}`);
    } else {
      logger.info(`Duplicate skipped: ${dedupeKey}`);
    }
  }
}

module.exports = { handleReactionEvent };
