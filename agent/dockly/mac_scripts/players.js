function readPlayer(bundleId, name, spotify) {
  const app = Application(bundleId);
  if (!app.running()) return null;
  const playerState = app.playerState();
  if (playerState !== "playing" && playerState !== "paused") return null;
  const track = app.currentTrack();
  const repeat = spotify ? (app.repeating() ? 2 : 0) : ({ off: 0, all: 2, one: 1 })[app.songRepeat()];
  return {
    app: name,
    title: track.name(),
    artist: track.artist(),
    album: track.album(),
    playing: playerState === "playing",
    position: app.playerPosition(),
    duration: track.duration() / (spotify ? 1000 : 1),
    shuffle: spotify ? app.shuffling() : app.shuffleEnabled(),
    repeat,
    artworkUrl: spotify ? track.artworkUrl() : null,
  };
}

function run() {
  const players = [];
  for (const args of [["com.apple.Music", "Apple Music", false], ["com.spotify.client", "Spotify", true]]) {
    try {
      const player = readPlayer(...args);
      if (player && player.title) players.push(player);
    } catch (_) {
      // This application may have no scriptable track, or Automation may be denied.
    }
  }
  return JSON.stringify(players);
}
