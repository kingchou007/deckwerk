import '../player/player.css';
import '../appChrome.css';
import './presenter.css';
import '../lightTheme.css';
import { applyUiTheme } from '../uiTheme.js';
import type { DeckSession } from '@shared/ipc.js';
import { bindSpeakerKeys, createSpeakerView } from './speakerView.js';
import { installWindowApiPosterProvider } from '../player/previewPosterProvider.js';

applyUiTheme();

// Thumbnails in Speaker View take their frames from the main process, so this
// window never opens a video pipeline for a preview (see posterCache.ts).
installWindowApiPosterProvider();

/**
 * The desktop Speaker View window. The view itself is shared with the browser
 * collaboration client; this file is only the Electron transport for it.
 */

const fullscreen = document.createElement('button');
fullscreen.className = 'speaker-fullscreen';
fullscreen.textContent = 'Speaker full screen';
fullscreen.title = 'Toggle full screen for Speaker View';
fullscreen.setAttribute('aria-pressed', 'false');
fullscreen.addEventListener('click', async () => {
  fullscreen.disabled = true;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    fullscreen.title = 'Full screen is unavailable in this window';
  } finally {
    fullscreen.disabled = false;
  }
});
document.addEventListener('fullscreenchange', () => {
  const active = Boolean(document.fullscreenElement);
  fullscreen.textContent = active ? 'Exit speaker full screen' : 'Speaker full screen';
  fullscreen.setAttribute('aria-pressed', String(active));
});

const windowShare = new URLSearchParams(location.search).has('windowShare');
const audienceFullscreen = document.createElement('button');
audienceFullscreen.className = 'audience-fullscreen';
audienceFullscreen.textContent = 'Audience full screen';
audienceFullscreen.title = 'Toggle full screen for the shared Audience Slides window';
audienceFullscreen.addEventListener('click', () => window.api.sendPresentCommand({ type: 'toggleAudienceFullscreen' }));

const view = createSpeakerView({
  canSwapDisplays: !windowShare,
  extraActions: windowShare ? [audienceFullscreen, fullscreen] : [fullscreen],
  host: document.getElementById('root')!,
  liveVideos: true,
  resolveSrc: (src) => window.api.assetUrl(src),
  onCommand: (command) => window.api.sendPresentCommand(command),
  onNotesChange: (slideId, notes) => window.api.editPresentNotes(slideId, notes),
});

if (windowShare) {
  const hint = document.createElement('p');
  hint.className = 'speaker-share-hint';
  hint.textContent = 'In your meeting, share the window named “DeckWerk — Audience Slides”.';
  document.querySelector('.speaker-view footer')?.prepend(hint);
}

async function load(session: DeckSession): Promise<void> {
  view.setDeck(session.deck);
  view.setTheme(await window.api.loadTheme());
}

let receivedDeck = false;
window.api.onDeckState((session) => {
  receivedDeck = true;
  void load(session);
});
window.api.onPresentState((state) => view.setState(state));
window.addEventListener('resize', () => view.refresh());
bindSpeakerKeys(window, (command) => window.api.sendPresentCommand(command), view);

void window.api.getDeck().then((session) => {
  if (!receivedDeck && session) return load(session);
});
