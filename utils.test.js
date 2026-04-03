'use strict';

const { extractMentions, isRealUser } = require('../src/utils/userUtils');
const { buildMessageDedupeKey, buildReactionDedupeKey } = require('../src/utils/buzzUtils');

// ── extractMentions ───────────────────────────────────────────────────────────

describe('extractMentions', () => {
  test('extracts a single mention', () => {
    expect(extractMentions('Hey <@U12345> great job!')).toEqual(['U12345']);
  });

  test('extracts multiple unique mentions', () => {
    expect(extractMentions('🐝 <@U111> and <@U222> you rock')).toEqual(['U111', 'U222']);
  });

  test('deduplicates repeated mentions', () => {
    expect(extractMentions('<@U111> and <@U111> again')).toEqual(['U111']);
  });

  test('handles mention with display name alias', () => {
    expect(extractMentions('<@U999|jane.doe>')).toEqual(['U999']);
  });

  test('returns empty array when no mentions', () => {
    expect(extractMentions('🐝 great work everyone')).toEqual([]);
  });

  test('returns empty array on empty string', () => {
    expect(extractMentions('')).toEqual([]);
  });
});

// ── isRealUser ────────────────────────────────────────────────────────────────

describe('isRealUser', () => {
  const base = { id: 'U123', deleted: false, is_bot: false, is_app_user: false };

  test('accepts a normal human user', () => {
    expect(isRealUser(base)).toBe(true);
  });

  test('rejects deleted user', () => {
    expect(isRealUser({ ...base, deleted: true })).toBe(false);
  });

  test('rejects bot user', () => {
    expect(isRealUser({ ...base, is_bot: true })).toBe(false);
  });

  test('rejects app user', () => {
    expect(isRealUser({ ...base, is_app_user: true })).toBe(false);
  });

  test('rejects Slackbot by ID', () => {
    expect(isRealUser({ ...base, id: 'USLACKBOT' })).toBe(false);
  });

  test('rejects null/undefined', () => {
    expect(isRealUser(null)).toBe(false);
    expect(isRealUser(undefined)).toBe(false);
  });
});

// ── dedupe keys ───────────────────────────────────────────────────────────────

describe('buildMessageDedupeKey', () => {
  test('produces expected format', () => {
    expect(
      buildMessageDedupeKey({ channelId: 'C01', messageTs: '1234.5678', receiverUserId: 'U99' })
    ).toBe('message:C01:1234.5678:receiver:U99');
  });
});

describe('buildReactionDedupeKey', () => {
  test('produces expected format', () => {
    expect(
      buildReactionDedupeKey({
        channelId: 'C01',
        messageTs: '1234.5678',
        giverUserId: 'U10',
        receiverUserId: 'U99',
      })
    ).toBe('reaction:C01:1234.5678:giver:U10:receiver:U99');
  });

  test('different givers on same message produce different keys', () => {
    const base = { channelId: 'C01', messageTs: '1111', receiverUserId: 'U99' };
    const key1 = buildReactionDedupeKey({ ...base, giverUserId: 'U10' });
    const key2 = buildReactionDedupeKey({ ...base, giverUserId: 'U20' });
    expect(key1).not.toBe(key2);
  });
});
