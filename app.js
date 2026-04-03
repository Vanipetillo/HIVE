'use strict';

const { App } = require('@slack/bolt');
const { handleMessageEvent } = require('./handlers/messageHandler');
const { handleReactionEvent } = require('./handlers/reactionHandler');

const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  signingSecret: process.env.SLACK_SIGNING_SECRET,
  socketMode: process.env.SLACK_APP_TOKEN ? true : false,
  appToken: process.env.SLACK_APP_TOKEN,
});

// A) Buzz via 🐝 in message text
app.message(async ({ message, client, logger }) => {
  try {
    await handleMessageEvent({ message, client, logger });
  } catch (err) {
    logger.error('Error in message handler:', err);
  }
});

// B) Buzz via 🐝 reaction added
app.event('reaction_added', async ({ event, client, logger }) => {
  try {
    await handleReactionEvent({ event, client, logger });
  } catch (err) {
    logger.error('Error in reaction_added handler:', err);
  }
});

(async () => {
  await app.start(process.env.PORT || 3000);
  console.log('⚡ Buzz bot is running');
})();

module.exports = { app };
