/**
 * Carnal Roulette — Screen Interaction Controller
 * Handles mouse, keyboard and on-screen action buttons
 */

const Interaction = {
  init() {
    // === ON-SCREEN ACTION BUTTONS ===
    document.querySelectorAll('.pov-action').forEach(btn => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        this.performAction(action);
      });

      // Hold support
      let holdTimer = null;
      btn.addEventListener('mousedown', () => {
        holdTimer = setInterval(() => {
          const action = btn.dataset.action;
          this.performAction(action, 0.7);
        }, 200);
      });
      btn.addEventListener('mouseup', () => {
        if (holdTimer) clearInterval(holdTimer);
      });
      btn.addEventListener('mouseleave', () => {
        if (holdTimer) clearInterval(holdTimer);
      });
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      const keyMap = {
        '1': 'thrust',
        '2': 'tease',
        '3': 'deep',
        '4': 'rhythm',
        ' ': 'intensify',
      };
      if (keyMap[e.key]) {
        e.preventDefault();
        this.performAction(keyMap[e.key]);
      }
    });

    // Exit the screen-based POV scene.
    document.getElementById('btn-exit-scene').addEventListener('click', () => {
      this.exitScene();
    });

    console.log('[Interaction] Initialized');
  },

  performAction(actionType, intensityMod = 1) {
    const result = GameLogic.applyAction(actionType, intensityMod);
    if (!result) return;

    // Visual feedback
    this.applyVisualFeedback(actionType, result);

    // Audio feedback
    Audio.playActionSound(actionType, result.avgClimax);

    // Generate partner reaction text
    for (const p of result.partners) {
      const reaction = GameLogic.generateReaction(p);
      this.showReactionText(reaction);
    }


  },

  applyVisualFeedback(actionType, result) {
    // Flash the climax meter
    const fill = document.getElementById('climax-fill');
    fill.style.filter = `brightness(${1 + result.avgClimax / 50})`;

    // Make partner meshes react
    if (result.avgClimax > 70) {
      // Intense reaction — screen pulse
      document.getElementById('pov-overlay').style.boxShadow =
        `inset 0 0 ${50 + result.avgClimax}px rgba(255,0,100,${result.avgClimax / 300})`;
    }
  },

  showReactionText(text) {
    const hud = document.getElementById('hud-act');
    const original = hud.textContent;
    hud.style.transition = 'none';
    hud.textContent = `💬 ${text}`;
    hud.style.color = '#ff88cc';
    setTimeout(() => {
      hud.style.transition = 'all 0.5s';
      hud.textContent = original;
      hud.style.color = '';
    }, 2500);
  },

  exitScene() {
    document.getElementById('pov-overlay').classList.add('hidden');
    document.getElementById('recording-bar').classList.add('hidden');
    document.getElementById('asset-pipeline').style.display = 'block';

    GameLogic.pause();
    POVScene.destroy();
  },
};
