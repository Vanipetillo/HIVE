'use strict';

const cron = require('node-cron');
const { db } = require('../db');

const LEADERBOARD_CHANNEL = process.env.LEADERBOARD_CHANNEL_ID; // #buzz-leaderboard

/**
 * Queries the current week's BuzzEvents and posts a formatted
 * leaderboard to the designated Slack channel.
 *
 * "Current week" = Monday 00:00:00 UTC → now.
 */
async function postWeeklyLeaderboard(client, logger) {
  if (!LEADERBOARD_CHANNEL) {
    logger.warn('LEADERBOARD_CHANNEL_ID not set — skipping leaderboard post');
    return;
  }

  const weekStart = getMondayUTC();
  logger.info(`Posting leaderboard for week starting ${weekStart}`);

  // Top receivers this week (max 10)
  const rows = await db.all(
    `SELECT receiver_user_id, COUNT(*) AS buzz_count
       FROM buzz_events
      WHERE event_ts >= ?
      GROUP BY receiver_user_id
      ORDER BY buzz_count DESC
      LIMIT 10`,
    [weekStart]
  );

  if (!rows.length) {
    await client.chat.postMessage({
      channel: LEADERBOARD_CHANNEL,
      text: '🐝 No buzzes recorded this week yet — be the first to recognise a teammate!',
    });
    return;
  }

  // Total stats
  const stats = await db.get(
    `SELECT COUNT(*) AS total_buzzes,
            COUNT(DISTINCT giver_user_id) AS givers,
            COUNT(DISTINCT receiver_user_id) AS receivers
       FROM buzz_events WHERE event_ts >= ?`,
    [weekStart]
  );

  const medals = ['🥇', '🥈', '🥉'];
  const lines = rows.map((row, i) => {
    const medal = medals[i] ?? `${i + 1}.`;
    const pts = row.buzz_count;
    return `${medal}  <@${row.receiver_user_id}>  —  *${pts} ${pts === 1 ? 'buzz' : 'buzzes'}*`;
  });

  const blocks = [
    {
      type: 'header',
      text: { type: 'plain_text', text: '🐝 Weekly Buzz Leaderboard', emoji: true },
    },
    {
      type: 'context',
      elements: [
        {
          type: 'mrkdwn',
          text: `Week of *${formatDate(weekStart)}*  ·  ${stats.total_buzzes} total buzzes  ·  ${stats.receivers} people recognised`,
        },
      ],
    },
    { type: 'divider' },
    {
      type: 'section',
      text: { type: 'mrkdwn', text: lines.join('\n') },
    },
    { type: 'divider' },
    {
      type: 'context',
      elements: [
        {
          type: 'mrkdwn',
          text: `Send a 🐝 buzz anytime by mentioning a teammate with 🐝 in any channel, or react 🐝 to their message.`,
        },
      ],
    },
  ];

  await client.chat.postMessage({
    channel: LEADERBOARD_CHANNEL,
    text: '🐝 Weekly Buzz Leaderboard is here!', // fallback for notifications
    blocks,
  });

  logger.info('Leaderboard posted successfully');
}

/**
 * Registers a cron job: every Monday at 09:00 UTC.
 * Call once at startup.
 */
function scheduleLeaderboard(client, logger) {
  // '0 9 * * 1' = 09:00 on Monday
  cron.schedule('0 9 * * 1', () => {
    postWeeklyLeaderboard(client, logger).catch((err) =>
      logger.error('Leaderboard post failed:', err)
    );
  }, { timezone: 'UTC' });

  logger.info('Leaderboard cron scheduled: every Monday 09:00 UTC');
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Returns the ISO timestamp for Monday 00:00:00 UTC of the current week. */
function getMondayUTC() {
  const now = new Date();
  const day = now.getUTCDay(); // 0=Sun … 6=Sat
  const diffDays = (day === 0 ? -6 : 1 - day); // shift to Monday
  const monday = new Date(now);
  monday.setUTCDate(now.getUTCDate() + diffDays);
  monday.setUTCHours(0, 0, 0, 0);
  return monday.toISOString();
}

function formatDate(isoString) {
  return new Date(isoString).toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
  });
}

module.exports = { scheduleLeaderboard, postWeeklyLeaderboard };
