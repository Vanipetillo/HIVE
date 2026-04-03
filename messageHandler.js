'use strict';

const { extractMentions, resolveRealReceivers } = require('../utils/userUtils');
const { buildMessageDedupeKey, createBuzzEvent } = require('../utils/buzzUtils');

const BUZZ_EMOJI = '🐝';

/**
 * Handler for path A: Buzz triggered by 🐝 in message text.
 *
 * Rules applied:
 *  1. Ignore if message text does not contain 🐝
 *  2. Extract @mentions from text
 *  3. Filter to real users only (no bots, app users, deleted)
 *  4. Cap at 3 receivers (after filtering)
 *  5. Create one BuzzEvent per receiver
 *
 * Subtypes ignored: bot_message, message_changed, message_deleted, etc.
 * Only plain new user messages are processed.
 */
async function handleMessageEvent({ message, client, logger }) {
  // Only process top-level user messages (ignore edits, deletes, bot messages)
  if (message.subtype) {
    logger.debug(`Skipping message subtype: ${message.subtype}`);
    return;
  }

  const text = message.text || '';

  // Rule 1: must contain 🐝
  if (!text.includes(BUZZ_EMOJI)) return;

  logger.info(`Buzz message detected in channel ${message.channel} ts=${message.ts}`);

  // Rule 2: extract @mentions
  const mentionedIds = extractMentions(text);
  if (!mentionedIds.length) {
    logger.info('No @mentions found — ignoring buzz');
    return;
  }

  // Rule 3 + 4: filter to real users, cap at 3
  const receivers = await resolveRealReceivers(mentionedIds, client, logger);
  if (!receivers.length) {
    logger.info('No real user receivers after filtering — ignoring buzz');
    return;
  }

  // Rule 5: one BuzzEvent per receiver
  for (const receiverId of receivers) {
    const dedupeKey = buildMessageDedupeKey({
      channelId: message.channel,
      messageTs: message.ts,
      receiverUserId: receiverId,
    });

    const inserted = await createBuzzEvent({
      source_type: 'message_text',
      giver_user_id: message.user,
      receiver_user_id: receiverId,
      channel_id: message.channel,
      message_ts: message.ts,
      event_ts: message.event_ts ?? message.ts,
      dedupe_key: dedupeKey,
      raw_text_snapshot: text.slice(0, 500), // truncate for storage safety
    });

    if (inserted) {
      logger.info(`BuzzEvent created: ${dedupeKey}`);
    } else {
      logger.info(`Duplicate skipped: ${dedupeKey}`);
    }
  }
}

module.exports = { handleMessageEvent };
