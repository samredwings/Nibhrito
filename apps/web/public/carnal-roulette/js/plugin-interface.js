/**
 * Nibhrito RPC bridge for the opaque-origin Carnal Roulette iframe.
 * Authenticate messages by Window identity, never by origin string.
 */
(() => {
  const VERSION = '2.1';
  const ALLOWED_EVENTS = new Set([
    'character-mood-change',
    'relationship-shift',
    'dialogue-trigger',
  ]);
  const pending = new Map();
  let requestId = 0;

  const receive = (event) => {
    if (event.source !== window.parent) return;
    const message = event.data;
    if (!message || typeof message !== 'object' ||
        message.type !== 'carnal-roulette-rpc-response' ||
        message.version !== VERSION ||
        !Number.isSafeInteger(message.id)) return;

    const request = pending.get(message.id);
    if (!request) return;
    clearTimeout(request.timeout);
    pending.delete(message.id);
    if (typeof message.error === 'string' && message.error) {
      request.reject(new Error(message.error));
    } else {
      request.resolve(message.result);
    }
  };

  window.addEventListener('message', receive);

  const request = (method, params = {}) => new Promise((resolve, reject) => {
    if (window.parent === window) {
      reject(new Error('Nibhrito parent bridge is unavailable outside the embedded runtime.'));
      return;
    }
    requestId = requestId >= Number.MAX_SAFE_INTEGER ? 1 : requestId + 1;
    const id = requestId;
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Nibhrito RPC timed out: ${method}`));
    }, 10_000);
    pending.set(id, { resolve, reject, timeout });
    window.parent.postMessage({
      type: 'carnal-roulette-rpc',
      version: VERSION,
      id,
      method,
      params,
    }, '*');
  });

  window.PluginInterface = {
    request,
    getCharacter: (characterId) => request('getCharacter', { characterId }),
    getSceneContext: () => request('getSceneContext'),
    getCharacterMedia: (characterId, assetType) => request('getCharacterMedia', { characterId, assetType }),
    triggerNarrativeEvent(eventType, data = {}) {
      if (!ALLOWED_EVENTS.has(eventType)) {
        return Promise.reject(new Error('Unsupported narrative event type.'));
      }
      return request('triggerNarrativeEvent', { eventType, data });
    },
    dispose() {
      window.removeEventListener('message', receive);
      for (const [id, entry] of pending) {
        clearTimeout(entry.timeout);
        entry.reject(new Error('Nibhrito runtime bridge disposed.'));
        pending.delete(id);
      }
    },
  };
})();
