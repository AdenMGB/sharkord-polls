const PLUGIN_ID = 'sharkord-polls';
const React = window.__SHARKORD_REACT__;
const { actions } = window.__SHARKORD_STORE__;

const PollMessage = ({ messageId, channelId, props: pollProps }) => {
  const [pendingIndex, setPendingIndex] = React.useState(null);
  const [error, setError] = React.useState(null);
  const [localProps, setLocalProps] = React.useState(pollProps);

  React.useEffect(() => {
    setLocalProps(pollProps);
  }, [pollProps]);

  const handleVote = async (optionIndex) => {
    if (localProps.closed) return;

    setError(null);
    setPendingIndex(optionIndex);

    try {
      const result = await actions.executePluginAction(PLUGIN_ID, 'vote', {
        pollId: localProps.pollId,
        optionIndex
      });

      if (result?.props) {
        setLocalProps(result.props);
      }
    } catch (err) {
      setError(err?.message ?? 'Vote failed');
    } finally {
      setPendingIndex(null);
    }
  };

  return React.createElement(
    'div',
    {
      className:
        'flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3 text-sm'
    },
    localProps.options?.map((option, index) => {
      const total = localProps.totalVotes || 0;
      const pct =
        total > 0 ? Math.round((option.votes / total) * 100) : 0;
      const isPending = pendingIndex === index;

      return React.createElement(
        'button',
        {
          key: `${localProps.pollId}-${index}`,
          type: 'button',
          disabled: localProps.closed || pendingIndex !== null,
          className:
            'flex flex-col gap-1 rounded-md border border-border bg-background px-3 py-2 text-left transition-colors hover:bg-accent disabled:opacity-60',
          onClick: () => handleVote(index)
        },
        React.createElement('span', null, option.text),
        React.createElement(
          'span',
          { className: 'text-xs text-muted-foreground' },
          localProps.closed || total > 0
            ? `${option.votes} vote${option.votes === 1 ? '' : 's'} (${pct}%)`
            : isPending
              ? 'Saving…'
              : 'Click to vote'
        )
      );
    }),
    localProps.closed
      ? React.createElement(
          'span',
          { className: 'text-xs text-muted-foreground' },
          'Poll closed'
        )
      : null,
    error
      ? React.createElement(
          'span',
          { className: 'text-xs text-destructive' },
          error
        )
      : null
  );
};

export const messageComponents = {
  poll: PollMessage
};