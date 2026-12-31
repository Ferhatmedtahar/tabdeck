import { api } from './browser.js';

// The switcher page can run inside a web page (the overlay), where Firefox
// gives it only basic extension APIs. So it asks the background for
// everything through runtime messages, which work everywhere.
export async function call(type, payload = {}) {
  const response = await api.runtime.sendMessage({ type, ...payload });
  if (response?.error) throw new Error(response.error);
  return response?.result;
}
