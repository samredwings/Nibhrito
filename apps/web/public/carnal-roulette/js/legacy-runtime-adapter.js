/* Compatibility glue for the uploaded v3 source: its HTML called these globals,
 * but the Dropbox snapshot omitted their implementation. All image/model files
 * stay in this browser tab; there is no remote upload endpoint. */
(() => {
  const MAX_ASSET_BYTES = 50 * 1024 * 1024;
  const slots = new Map();
  const bodyParts = {};
  const sceneTypes = new Set(['bedroom', 'dungeon', 'mirror', 'outdoor', 'pool']);

  const ensureGamePartners = (count) => {
    const cast = Array.isArray(window.__nibhritoCharacters) ? window.__nibhritoCharacters : [];
    GameLogic.partners = GameLogic.partners.filter((partner) => partner && partner.holes && typeof partner.holes === 'object').slice(0, count);
    while (GameLogic.partners.length < count) {
      const index = GameLogic.partners.length;
      const character = cast[index];
      const partner = GameLogic.addPartner(character?.name || `Partner ${index + 1}`);
      if (character) {
        partner.sourceCharacterId = character.id;
        partner.portraitUrl = character.visualProfile?.portraitUrl || null;
        partner.relationship = character.relationship || {};
      }
    }
    GameLogic.partners.forEach((partner, index) => {
      const character = cast[index];
      if (!character) return;
      partner.name = character.name;
      partner.sourceCharacterId = character.id;
      partner.portraitUrl = character.visualProfile?.portraitUrl || null;
      partner.relationship = character.relationship || {};
    });
  };

  const CharacterSystem = {
    characters: [],
    async importGLB(id, source) {
      const gltf = await window.AssetLoader.loadGLB(source);
      const record = { id, model: gltf, appearance: {}, assets: {} };
      this.characters = this.characters.filter((item) => item.id !== id).concat(record);
      return record;
    },
    async generateFromDescriptor(descriptor, charData) {
      const appearance = {
        bodyType: descriptor.body?.build?.curves > 0.7 ? 'curvy' : descriptor.body?.build?.muscle > 0.75 ? 'muscular' : 'average',
        height: Number(descriptor.body?.height) > 2.2 ? Number(descriptor.body.height) / 100 : Number(descriptor.body?.height) || 1.7,
        skinTone: descriptor.body?.skinTone || '#e8c4a0',
      };
      const record = { ...charData, id: descriptor.id || charData.id, appearance, descriptor, assets: charData.assets || {} };
      record.mesh = window.AssetLoader.generateProceduralBody(record);
      this.characters = this.characters.filter((item) => item.id !== record.id).concat(record);
      return record;
    },
    applyRelationshipPose(id, relationship) {
      const character = this.characters.find((item) => item.id === id);
      if (character) character.relationship = { ...relationship };
    },
    buildCharacterMesh(characterData) {
      const character = this.characters.find((item) => item.id === characterData.id) || characterData;
      if (character.model?.scene) return character.model.scene.clone(true);
      const mesh = character.mesh || window.AssetLoader.generateProceduralBody(character);
      const faceSource = character.assets?.faceMap || bodyParts.face;
      const torsoSource = character.assets?.bodyMap || bodyParts.torso;
      const genitalSource = character.assets?.genitalMap || bodyParts.genital;
      const handSource = character.assets?.handMap || bodyParts.hands;
      if (faceSource) {
        const head = mesh.children.find((child) => child.geometry?.type === 'SphereGeometry');
        if (head?.material) {
          const texture = window.AssetLoader.textureLoader.load(faceSource);
          texture.encoding = THREE.sRGBEncoding;
          head.material = new THREE.MeshStandardMaterial({ map: texture, color: 0xffffff, roughness: 0.62 });
        }
      }
      if (torsoSource) {
        const torso = mesh.children.find((child) => child.geometry?.type === 'CylinderGeometry' && !child.userData.bodyPart);
        if (torso?.material) {
          const texture = window.AssetLoader.textureLoader.load(torsoSource);
          texture.encoding = THREE.sRGBEncoding;
          torso.material = new THREE.MeshStandardMaterial({ map: texture, color: 0xffffff, roughness: 0.7 });
        }
      }
      for (const [part, source] of [['genital', genitalSource], ['hand', handSource]]) {
        if (!source) continue;
        const texture = window.AssetLoader.textureLoader.load(source);
        texture.encoding = THREE.sRGBEncoding;
        mesh.children.filter((child) => child.userData.bodyPart === part).forEach((child) => {
          child.material = new THREE.MeshStandardMaterial({ map: texture, color: 0xffffff, roughness: 0.65 });
        });
      }
      return mesh;
    },
  };

  const AssetPipeline = {
    assets: {},
    generationBusy: false,
    init() {
      document.querySelectorAll('.asset-file-input').forEach((input) => input.addEventListener('change', (event) => {
        const file = event.target.files?.[0];
        const slot = input.dataset.target;
        if (file && slot) this.acceptFile(slot, file);
      }));
      document.querySelectorAll('.btn-upload').forEach((button) => button.addEventListener('click', () => {
        document.querySelector(`.asset-file-input[data-target="${button.dataset.target}"]`)?.click();
      }));
      document.querySelectorAll('.bp-input').forEach((input) => input.addEventListener('change', (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/') || file.size > MAX_ASSET_BYTES) { input.value = ''; return; }
        const part = input.dataset.part;
        if (part) {
          if (bodyParts[part]) URL.revokeObjectURL(bodyParts[part]);
          bodyParts[part] = URL.createObjectURL(file);
          input.nextElementSibling.textContent = `${file.name} · local`;
        }
      }));
      document.getElementById('btn-generate-assets')?.addEventListener('click', () => void this.generateAssets());
      document.querySelectorAll('[data-kink]').forEach((input) => input.addEventListener('change', () => this.syncKinks()));
      document.querySelectorAll('.count-btn').forEach((button) => button.addEventListener('click', () => {
        const count = Math.max(1, Math.min(4, Number(button.dataset.count) || 1));
        document.querySelectorAll('.count-btn').forEach((item) => item.classList.toggle('active', item === button));
        GameLogic.config.partnerCount = count;
        ensureGamePartners(count);
        this.updateAssetSlots(count);
      }));
      document.getElementById('intensity-slider')?.addEventListener('input', (event) => {
        const value = Number(event.target.value);
        GameLogic.config.intensityLevel = value;
        document.getElementById('intensity-label').textContent = `${value} — ${value <= 3 ? 'Gentle' : value <= 6 ? 'Balanced' : 'High'}`;
      });
      document.getElementById('scene-type')?.addEventListener('change', (event) => {
        if (sceneTypes.has(event.target.value)) GameLogic.config.sceneType = event.target.value;
      });
      document.getElementById('round-duration')?.addEventListener('change', (event) => {
        const duration = Number(event.target.value);
        if ([3, 5, 8, 15].includes(duration)) GameLogic.config.roundDuration = duration;
      });
      this.updateAssetSlots(Number(new URLSearchParams(location.search).get('partnerCount')) || 1);
      this.syncKinks();
      return Promise.resolve();
    },
    applyNibhritoCharacters(characters) {
      const cast = Array.isArray(characters) ? characters.slice(0, 4) : [];
      if (!cast.length) return;
      window.__nibhritoCharacters = cast;
      const count = Math.min(4, Math.max(Number(GameLogic.config.partnerCount) || 1, cast.length));
      GameLogic.config.partnerCount = count;
      GameLogic.partners = [];
      ensureGamePartners(count);
      this.updateAssetSlots(count);
    },
    syncKinks() {
      GameLogic.config.kinks = [...document.querySelectorAll('[data-kink]:checked')].map((input) => input.dataset.kink);
    },
    acceptFile(slot, file) {
      const isModel = /\.glb$/i.test(file.name) || file.type === 'model/gltf-binary';
      const isImage = file.type.startsWith('image/');
      if ((!isImage && !isModel) || file.size <= 0 || file.size > MAX_ASSET_BYTES) {
        this.setGenerationStatus('Choose an image or GLB up to 50 MB.', 0);
        return;
      }
      if (slots.has(slot)) URL.revokeObjectURL(slots.get(slot).url);
      const url = URL.createObjectURL(file);
      slots.set(slot, { file, url, kind: isModel ? 'model' : 'image' });
      this.assets[slot] = { file, url, kind: isModel ? 'model' : 'image' };
      const preview = document.getElementById(`preview-${slot}`);
      const status = document.getElementById(`status-${slot}`);
      if (preview) {
        preview.replaceChildren();
        if (isImage) {
          const image = document.createElement('img');
          image.alt = `${slot} local asset preview`;
          image.src = url;
          image.style.cssText = 'width:100%;height:100%;object-fit:cover';
          preview.appendChild(image);
        } else preview.textContent = 'GLB model selected';
      }
      if (status) status.textContent = `${file.name} · ${Math.round(file.size / 1024)} KB`;
      this.setGenerationStatus('Asset selected locally. Ready to build scene.', 0);
      const button = document.getElementById('btn-generate-assets');
      if (button) button.disabled = false;
    },
    updateAssetSlots(count) {
      document.querySelectorAll('[data-slot^="partner"]').forEach((slot) => {
        const number = Number(slot.dataset.slot.replace('partner', ''));
        slot.hidden = number > count;
      });
      const button = document.getElementById('btn-generate-assets');
      if (button) button.disabled = this.generationBusy;
    },
    setGenerationStatus(message, progress) {
      const status = document.getElementById('gen-status');
      const bar = document.getElementById('gen-progress');
      const fill = document.getElementById('gen-progress-fill');
      if (status) status.textContent = message;
      if (bar) bar.style.display = progress > 0 && progress < 100 ? 'block' : 'none';
      if (fill) fill.style.width = `${Math.max(0, Math.min(100, progress))}%`;
    },
    async generateAssets() {
      if (this.generationBusy) return;
      this.generationBusy = true;
      const button = document.getElementById('btn-generate-assets');
      if (button) button.disabled = true;
      try {
        const count = Math.max(1, Math.min(4, Number(GameLogic.config.partnerCount) || 1));
        this.setGenerationStatus('Preparing local adult character meshes…', 10);
        for (let index = 1; index <= count; index += 1) {
          const key = `partner${index}`;
          const selected = slots.get(key);
          const sourceCharacter = window.__nibhritoCharacters?.[index - 1] || null;
          const runtimePartner = GameLogic.partners[index - 1];
          const appearance = sourceCharacter?.appearance || {};
          const portraitUrl = sourceCharacter?.visualProfile?.portraitUrl || runtimePartner?.portraitUrl || null;
          const profile = {
            id: key,
            sourceCharacterId: sourceCharacter?.id || runtimePartner?.sourceCharacterId || null,
            name: runtimePartner?.name || sourceCharacter?.name || `Partner ${index}`,
            appearance: {
              bodyType: appearance.bodyType || appearance.build || 'average',
              height: Number(appearance.height) > 2.2 ? Number(appearance.height) / 100 : Number(appearance.height) || 1.7,
              skinTone: appearance.skinTone || '#e8c4a0',
            },
            assets: {},
          };
          if (portraitUrl) profile.assets.faceMap = portraitUrl;
          if (selected?.kind === 'model') {
            const gltf = await window.AssetLoader.loadGLB(selected.url);
            CharacterSystem.characters = CharacterSystem.characters.filter((item) => item.id !== key).concat({ ...profile, model: gltf });
            this.assets[key] = { ...selected, characterData: { ...profile, model: gltf } };
          } else {
            if (selected?.kind === 'image') profile.assets.faceMap = selected.url;
            if (bodyParts.face) profile.assets.faceMap = bodyParts.face;
            if (bodyParts.torso) profile.assets.bodyMap = bodyParts.torso;
            if (bodyParts.genital) profile.assets.genitalMap = bodyParts.genital;
            if (bodyParts.hands) profile.assets.handMap = bodyParts.hands;
            profile.mesh = window.AssetLoader.generateProceduralBody(profile);
            CharacterSystem.characters = CharacterSystem.characters.filter((item) => item.id !== key).concat(profile);
            this.assets[key] = { ...selected, characterData: profile };
          }
          this.setGenerationStatus(`Prepared ${index}/${count} adult character mesh(es)…`, 10 + index / count * 55);
        }
        GameLogic.init({
          partnerCount: count,
          roundDuration: GameLogic.config.roundDuration,
          intensityLevel: GameLogic.config.intensityLevel,
          sceneType: GameLogic.config.sceneType,
          kinks: [...(GameLogic.config.kinks || [])],
        });
        ensureGamePartners(count);
        const preview = document.getElementById('scene-preview');
        preview?.classList.add('scene-preview-ready');
        preview?.querySelector('.preview-placeholder')?.replaceChildren(document.createTextNode('Local meshes ready · scene configured'));
        this.setGenerationStatus('Initializing the first-person 3D scene…', 80);
        await POVScene.init('pov-container');
        window.InteractionController?.init(POVScene.scene, POVScene.camera);
        Interaction.init();
        GameLogic.start();
        const enter = document.getElementById('btn-start-pov');
        if (enter) {
          enter.textContent = 'START POV SIMULATION';
          enter.setAttribute('aria-label', 'Start the first-person scene view');
          enter.disabled = false;
          enter.style.display = 'inline-flex';
          enter.onclick = () => POVScene.enterPOV();
        }
        this.setGenerationStatus('POV simulation ready. Start the scene on this screen.', 100);
      } catch (error) {
        this.setGenerationStatus(`Scene build failed: ${error instanceof Error ? error.message : 'unknown error'}`, 0);
      } finally {
        this.generationBusy = false;
        if (button) button.disabled = false;
      }
    },
  };

  window.CharacterSystem = CharacterSystem;
  window.AssetPipeline = AssetPipeline;

})();
