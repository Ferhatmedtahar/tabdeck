import { api } from '../shared/browser.js';

// A quick tap can be over before the deck has loaded. What it misses is kept
// here until it asks for it.
let missed = { steps: 0, released: false };

export function resetDeck() {
  missed = { steps: 0, released: false };
}

export function takeMissed() {
  const taken = missed;
  resetDeck();
  return taken;
}

// Resolves to true when the deck opened from this tab got the message.
// tabId is null when the deck is in its own window. Otherwise it is a frame in
// that tab, which Firefox only reaches through tabs.sendMessage.
async function tellDeck(action, tabId) {
  const message = { type: 'tabdeck:deck', action, tabId };
  const sent = tabId === null ? api.runtime.sendMessage(message) : api.tabs.sendMessage(tabId, message);
  return (await sent.catch(() => null)) === true;
}

export async function stepDeck(tabId) {
  if (!(await tellDeck('step', tabId))) missed.steps += 1;
}

export async function releaseDeck(tabId) {
  if (!(await tellDeck('release', tabId))) missed.released = true;
}
