# sharkord-polls

Channel polls for [Sharkord](https://github.com/Sharkord/sharkord) using plugin SDK v2.

## Features

- `/poll` creates an interactive poll with vote buttons on the plugin message.
- `/poll-close` closes a poll (moderators).
- Voters can change their vote; tallies refresh via message components.

## Install

Copy this folder into your server data `plugins` directory (or symlink it), enable the plugin in **Server settings → Plugins**, and restart the server.

```text
manifest.json
server/index.js
client/index.js
```

The client bundle uses `window.__SHARKORD_REACT__` and `window.__SHARKORD_STORE__` from the host app (no separate bundler required for this sample).

## License

MIT