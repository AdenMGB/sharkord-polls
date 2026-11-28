const PLUGIN_ID = 'sharkord-polls';
const POLL_PREFIX = 'poll:';
const MAX_OPTIONS = 10;
const MIN_OPTIONS = 2;

const parseOptions = (raw) => {
  const parts = raw
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (parts.length < MIN_OPTIONS || parts.length > MAX_OPTIONS) {
    throw new Error(
      `Provide between ${MIN_OPTIONS} and ${MAX_OPTIONS} comma-separated options`
    );
  }

  return parts;
};

const pollStorageKey = (pollId) => `${POLL_PREFIX}${pollId}`;

const toComponentProps = (poll) => ({
  pollId: poll.pollId,
  question: poll.question,
  options: poll.options.map((text, index) => ({
    text,
    votes: poll.voteCounts[index] ?? 0
  })),
  totalVotes: poll.voteCounts.reduce((sum, count) => sum + count, 0),
  closed: poll.closed,
  closesAt: poll.closesAt ?? null
});

const closePoll = async (ctx, pollId) => {
  const poll = await ctx.storage.get(pollStorageKey(pollId));

  if (!poll || poll.closed) return;

  poll.closed = true;
  await ctx.storage.set(pollStorageKey(pollId), poll);
  await ctx.messages.setComponents(poll.messageId, [
    { name: 'poll', props: toComponentProps(poll) }
  ]);
};

const onLoad = async (ctx) => {
  ctx.ui.enable();

  ctx.events.on('message:deleted', async ({ messageId }) => {
    const rows = await ctx.storage.list({ prefix: POLL_PREFIX, limit: 100 });

    for (const row of rows) {
      const poll = row.value;

      if (poll?.messageId === messageId) {
        await ctx.storage.delete(row.key);
      }
    }
  });

  ctx.commands.register({
    name: 'poll',
    description: 'Post a poll in this channel',
    args: [
      {
        name: 'question',
        type: 'string',
        required: true
      },
      {
        name: 'options',
        type: 'string',
        required: true,
        description: 'Comma-separated choices (2 to 10)'
      },
      {
        name: 'durationMinutes',
        type: 'number',
        required: false,
        description: 'Auto-close after this many minutes'
      }
    ],
    requires: 'SEND_MESSAGES',
    async executes(invoker, args) {
      const channelId = invoker.channelId;

      if (!channelId) {
        throw new Error('Open a channel before creating a poll');
      }

      const question = args.question.trim();
      const optionTexts = parseOptions(args.options);
      const pollId = crypto.randomUUID();
      const voteCounts = optionTexts.map(() => 0);
      const durationMinutes =
        typeof args.durationMinutes === 'number' && args.durationMinutes > 0
          ? Math.min(args.durationMinutes, 60 * 24 * 7)
          : null;
      const closesAt = durationMinutes
        ? Date.now() + durationMinutes * 60 * 1000
        : null;

      const poll = {
        pollId,
        messageId: null,
        channelId,
        question,
        options: optionTexts,
        voteCounts,
        voters: {},
        createdBy: invoker.userId,
        closed: false,
        closesAt
      };

      const { messageId } = await ctx.messages.send(
        channelId,
        `<p><strong>${question}</strong></p>`,
        {
          parentMessageId: invoker.parentMessageId,
          previews: false,
          components: [{ name: 'poll', props: toComponentProps(poll) }]
        }
      );

      poll.messageId = messageId;
      await ctx.storage.set(pollStorageKey(pollId), poll);

      if (closesAt) {
        const delay = closesAt - Date.now();

        setTimeout(() => {
          closePoll(ctx, pollId).catch((error) => {
            ctx.logger.error('poll auto-close failed: %s', error);
          });
        }, delay);
      }

      const closeHint = closesAt
        ? 'closes automatically'
        : 'use /poll-close to end voting';

      return { message: `Poll posted (${closeHint})` };
    }
  });

  ctx.commands.register({
    name: 'poll-close',
    description: 'Close a poll by message id',
    args: [{ name: 'messageId', type: 'number', required: true }],
    requires: 'MANAGE_MESSAGES',
    async executes(invoker, args) {
      const rows = await ctx.storage.list({ prefix: POLL_PREFIX, limit: 100 });
      const poll = rows
        .map((row) => row.value)
        .find((row) => row?.messageId === args.messageId);

      if (!poll) {
        throw new Error('No poll is attached to that message');
      }

      await closePoll(ctx, poll.pollId);

      return { ok: true };
    }
  });

  ctx.actions.register({
    name: 'vote',
    description: 'Vote on a poll option',
    requires: 'SEND_MESSAGES',
    async executes(invoker, payload) {
      const pollId = payload?.pollId;
      const optionIndex = payload?.optionIndex;

      if (typeof pollId !== 'string' || typeof optionIndex !== 'number') {
        throw new Error('Invalid vote payload');
      }

      const poll = await ctx.storage.get(pollStorageKey(pollId));

      if (!poll || poll.closed) {
        throw new Error('This poll is closed or no longer exists');
      }

      if (optionIndex < 0 || optionIndex >= poll.options.length) {
        throw new Error('Invalid option');
      }

      const previousVote = poll.voters[invoker.userId];

      if (previousVote === optionIndex) {
        return { unchanged: true, props: toComponentProps(poll) };
      }

      if (previousVote !== undefined) {
        poll.voteCounts[previousVote] = Math.max(
          0,
          (poll.voteCounts[previousVote] ?? 1) - 1
        );
      }

      poll.voteCounts[optionIndex] = (poll.voteCounts[optionIndex] ?? 0) + 1;
      poll.voters[invoker.userId] = optionIndex;

      await ctx.storage.set(pollStorageKey(pollId), poll);
      await ctx.messages.setComponents(poll.messageId, [
        { name: 'poll', props: toComponentProps(poll) }
      ]);

      return { props: toComponentProps(poll) };
    }
  });
};

export { onLoad };