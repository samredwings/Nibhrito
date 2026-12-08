/**
 * CARNAL ROULETTE POV — Main Application
 * Bootstraps all systems
 */

(async function main() {
  console.log('=== CARNAL ROULETTE POV v2.0 ===');
  console.log('Asset pipeline loading...');

  try {
    // Optional Nibhrito seed values; validate against the original module's supported selectors/ranges.
    const params = new URLSearchParams(window.location.search);
    const intensity = Math.min(10, Math.max(1, Number.parseInt(params.get('intensity') || '5', 10) || 5));
    const partnerCount = Math.min(4, Math.max(1, Number.parseInt(params.get('partnerCount') || '1', 10) || 1));
    const roundDuration = [3, 5, 8, 15].includes(Number(params.get('roundDuration'))) ? Number(params.get('roundDuration')) : 5;
    const sceneType = ['bedroom', 'dungeon', 'mirror', 'outdoor', 'pool'].includes(params.get('sceneType')) ? params.get('sceneType') : 'bedroom';
    document.getElementById('intensity-slider').value = String(intensity);
    document.getElementById('round-duration').value = String(roundDuration);
    document.getElementById('scene-type').value = sceneType;
    document.querySelectorAll('.count-btn').forEach(button => button.classList.toggle('active', Number(button.dataset.count) === partnerCount));

    // 1. Initialize UI Controller (binds DOM events)
    UIController.init();

    // 2. Initialize Asset Pipeline (handles uploads + generation)
    await AssetPipeline.init();

    // 3. Initialize game logic with defaults
    GameLogic.init({
      partnerCount,
      roundDuration,
      intensityLevel: intensity,
      sceneType,
    });

    // Persist mapped cast mood changes when the runtime event bus is available.
    if (typeof GameLogic.on === 'function' && window.PluginInterface?.triggerNarrativeEvent) {
      GameLogic.on('action-applied', (event) => {
        for (const partner of event.partners || []) {
          if (!partner.moodChanged || typeof partner.sourceCharacterId !== 'string') continue;
          void window.PluginInterface.triggerNarrativeEvent('character-mood-change', {
            characterId: partner.sourceCharacterId,
            mood: partner.mood,
            actionType: event.actionType,
            intensity: event.intensity,
            round: GameLogic.current.round,
          }).catch((error) => console.warn('[Nibhrito] Could not persist runtime mood event:', error));
        }
      });
    }
    const parentSceneContext = window.__nibhritoSceneContext;
    if (Number.isInteger(parentSceneContext?.intensity) && parentSceneContext.intensity >= 1 && parentSceneContext.intensity <= 10) {
      GameLogic.config.intensityLevel = parentSceneContext.intensity;
      document.getElementById('intensity-slider').value = String(parentSceneContext.intensity);
    }
    if (['bedroom', 'dungeon', 'mirror', 'outdoor', 'pool'].includes(parentSceneContext?.sceneType)) {
      GameLogic.config.sceneType = parentSceneContext.sceneType;
      document.getElementById('scene-type').value = parentSceneContext.sceneType;
    }
    AssetPipeline.syncKinks();
    if (Number.isInteger(window.__nibhritoPendingIntensity)) {
      GameLogic.config.intensityLevel = window.__nibhritoPendingIntensity;
      document.getElementById('intensity-slider').value = String(window.__nibhritoPendingIntensity);
      document.getElementById('intensity-label').textContent = `${window.__nibhritoPendingIntensity} — Synced from Nibhrito`;
      delete window.__nibhritoPendingIntensity;
    }

    // 4. Audio system (ready on first interaction)
    Audio.init();

    // 5. Recorder (ready when the POV scene starts)
    Recorder.init();

    // 6. Interaction (binds after POV scene init)
    // (called when the POV scene starts)

    console.log('[App] All systems initialized. Ready for asset upload.');

    // Boot scene config defaults
    document.querySelector(`.count-btn[data-count="${partnerCount}"]`)?.classList.add('active');

    // Update partner slots based on default count
    AssetPipeline.updateAssetSlots(partnerCount);
    window.parent.postMessage({ type: 'carnal-roulette-ready', version: '2.1' }, '*');

  } catch (err) {
    console.error('[App] Initialization error:', err);
    document.body.innerHTML = `
      <div style="color:red; padding:40px; text-align:center; font-family:monospace;">
        <h1>⚠️ INIT ERROR</h1>
        <pre>${err.message}\n${err.stack}</pre>
      </div>
    `;
  }
})();

window.addEventListener('message', (event) => {
  if (event.source !== window.parent) return;
  const message = event.data;
  if (!message || typeof message !== 'object') return;
  if (message.type === 'carnal-roulette-init' && message.version === '2.1') {
    const incomingCharacters = Array.isArray(message.characters) ? message.characters : [];
    window.__nibhritoCharacters = incomingCharacters
      .filter((character) => character && typeof character.id === 'string' && character.id.trim() && typeof character.name === 'string' && character.name.trim())
      .slice(0, 4)
      .map((character) => {
        const portraitUrl = character.visualProfile?.portraitUrl;
        const safePortrait = typeof portraitUrl === 'string' && portraitUrl.length <= 50 * 1024 * 1024 && /^(data:image\/|blob:|https?:\/\/)/i.test(portraitUrl)
          ? portraitUrl
          : null;
        return {
          id: character.id.slice(0, 128),
          name: character.name.trim().slice(0, 80),
          visualProfile: { portraitUrl: safePortrait },
          appearance: character.appearance && typeof character.appearance === 'object' ? character.appearance : {},
          relationship: character.relationship && typeof character.relationship === 'object' ? character.relationship : {},
        };
      });
    window.__nibhritoSceneContext = message.sceneContext && typeof message.sceneContext === 'object' ? message.sceneContext : null;
    window.AssetPipeline?.applyNibhritoCharacters?.(window.__nibhritoCharacters);
    const level = window.__nibhritoSceneContext?.intensity;
    if (Number.isInteger(level) && level >= 1 && level <= 10) {
      if (typeof GameLogic !== 'undefined' && GameLogic.config) GameLogic.config.intensityLevel = level;
      window.__nibhritoPendingIntensity = level;
    }
    return;
  }
  if (!message || message.namespace !== 'nibhrito-carnal-roulette' || message.version !== 1 || message.type !== 'scene-intensity') return;
  if (!Number.isInteger(message.intensity) || message.intensity < 1 || message.intensity > 10) return;
  if (typeof GameLogic !== 'undefined' && GameLogic.config) {
    GameLogic.config.intensityLevel = message.intensity;
    const slider = document.getElementById('intensity-slider');
    const label = document.getElementById('intensity-label');
    if (slider) slider.value = String(message.intensity);
    const actionSlider = document.querySelector('.intensity-range');
    const actionSliderValue = document.querySelector('#cr-interaction-intensity-slider .slider-value');
    if (actionSlider) actionSlider.value = String(message.intensity * 10);
    if (actionSliderValue) actionSliderValue.textContent = `${message.intensity * 10}%`;
    if (window.InteractionController) window.InteractionController.input.actionIntensity = message.intensity / 10;
    if (label) label.textContent = `${message.intensity} — Synced from Nibhrito`;
  } else {
    window.__nibhritoPendingIntensity = message.intensity;
  }
});
