'use strict';

const { db } = require('../db');

/**
 * Builds the dedupe key for a message-text-triggered Buzz.
 * Format: message:{channel_id}:{message_ts}:receiver:{receiver_user_id}
 */
function buildMessageDedupeKey({ channelId, messageTs, receiverUserId }) {
  return `message:${channelId}:${messageTs}:receiver:${receiverUserId}`;
}

/**
 * Builds the dedupe key for a reaction-triggered Buzz.
 * Format: reaction:{channel_id}:{message_ts}:giver:{giver_user_id}:receiver:{receiver_user_id}
 */
function buildReactionDedupeKey({ channelId, messageTs, giverUserId, receiverUserId }) {
  return `reaction:${channelId}:${messageTs}:giver:${giverUserId}:receiver:${receiverUserId}`;
}

/**
 * Attempts to insert a BuzzEvent row.
 * Returns true if inserted, false if the dedupe_key already existed (silent skip).
 *
 * @param {Object} event
 * @param {string} event.source_type       - 'message_text' | 'reaction'
 * @param {string} event.giver_user_id
 * @param {string} event.receiver_user_id
 * @param {string} event.channel_id
 * @param {string} event.message_ts
 * @param {string} event.event_ts
 * @param {string} event.dedupe_key
 * @param {string} [event.raw_text_snapshot]
 * @returns {Promise<boolean>} Whether the event was newly inserted
 */
async function createBuzzEvent(event) {
  const {
    source_type,
    giver_user_id,
    receiver_user_id,
    channel_id,
    message_ts,
    event_ts,
    dedupe_key,
    raw_text_snapshot = null,
  } = event;

  try {
    await db.run(
      `INSERT INTO buzz_events
         (source_type, giver_user_id, receiver_user_id, channel_id,
          message_ts, event_ts, raw_text_snapshot, dedupe_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        source_type,
        giver_user_id,
        receiver_user_id,
        channel_id,
        message_ts,
        event_ts,
        raw_text_snapshot,
        dedupe_key,
      ]
    );
    return true;
  } catch (err) {
    // SQLite UNIQUE constraint violation = duplicate — treat as idempotent success
    if (err.code === 'SQLITE_CONSTRAINT' || err.message?.includes('UNIQUE')) {
      return false;
    }
    throw err;
  }
}

module.exports = {
  buildMessageDedupeKey,
  buildReactionDedupeKey,
  createBuzzEvent,
};
