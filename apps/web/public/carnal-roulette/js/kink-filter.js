/* Explicit opt-in filter for the source runtime's randomized kink catalogue. */
const DEFAULT_ALLOWED_ACTS = new Set([
  'DEEP THROAT GAG REFLEX',
  'CUNNILINGUS • TONGUE FUCK',
  'FACE FUCK • TEARS & SLOP',
  'TITFUCK • COCK BETWEEN TITS',
  '69 • SIMULTANEOUS ORAL',
  'MISSIONARY • EYE CONTACT',
  'DOGGY STYLE • DEEP PENETRATION',
  'COWGIRL • RIDING BOUNCE',
  'REVERSE COWGIRL • ASS VIEW',
  'PRONE BONE • FACE DOWN ASS UP',
  'SCISSORING • CLIT GRIND',
]);
function filterKinkActs(actions, enabledKinks = [], partnerCount = 1) {
  const enabled = new Set(Array.isArray(enabledKinks) ? enabledKinks : []);
  return actions.filter((raw) => {
    const action = String(raw).toUpperCase();
    if (action.includes('FREE USE')) return false; // no negotiated boundary model in this source snapshot
    const needs = [];
    const alternatives = [];
    if (action.includes('BONDAGE')) alternatives.push(['bondage', 'bdsm']);
    if (action.includes('CHOKING') || action.includes('BREATH PLAY')) alternatives.push(['breath-play', 'bdsm']);
    if (action.includes('FACIAL')) { needs.push('facials'); needs.push('cum-play'); }
    if (action.includes('ANAL') || action.includes('ASS TO MOUTH') || action.includes('GAPING') || action.includes('PEGGING') || action.includes('RIMMING')) needs.push('anal');
    if (action.includes('ASS TO MOUTH')) needs.push('cum-play');
    if (action.includes('GANG BANG') && partnerCount < 2) return false;
    if (action.includes('FISTING')) { needs.push('anal'); needs.push('bdsm'); }
    if (action.includes('DOUBLE PENETRATION') || action.includes('DP ANAL') || action.includes('GANG BANG')) needs.push('group-play');
    if (action.includes('WATERSPORT') || action.includes('GOLDEN SHOWER')) needs.push('watersports');
    if (action.includes('CREampie'.toUpperCase()) || action.includes('BREED') || action.includes('CUM')) needs.push('cum-play');
    if (action.includes('PET PLAY')) needs.push('pet-play');
    if (action.includes('PUBLIC PLAY') || action.includes('EXPOSURE')) needs.push('exhibitionism');
    if (action.includes('EDGING') || action.includes('RUINED ORGASM')) needs.push('bdsm');
    // Every catalogue entry must be covered by a consent option; unknown entries default off.
    if (!needs.length && !alternatives.length) return DEFAULT_ALLOWED_ACTS.has(action);
    if (needs.some((kink) => !enabled.has(kink))) return false;
    if (alternatives.some((options) => !options.some((kink) => enabled.has(kink)))) return false;
    return true;
  });
}
function kinkActionAllowed(actionType, enabledKinks = [], partnerCount = 1) {
  const action = String(actionType).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const enabled = new Set(Array.isArray(enabledKinks) ? enabledKinks : []);
  const any = (...options) => options.some((option) => enabled.has(option));
  if (action.includes('free-use')) return false;
  if (action.includes('choke') || action.includes('breath-play')) return any('breath-play', 'bdsm');
  if (action.includes('spank') || action.includes('bondage')) return any('bondage', 'bdsm');
  if (action.includes('facial')) return enabled.has('facials') && enabled.has('cum-play');
  if (action.includes('breed') || action.includes('creampie') || action.includes('cum-play')) return enabled.has('cum-play');
  if (action.includes('watersport')) return enabled.has('watersports');
  if (action.includes('pet-play')) return enabled.has('pet-play');
  if (action.includes('public-play') || action.includes('exhibition')) return enabled.has('exhibitionism');
  if (action.includes('gangbang')) return enabled.has('group-play') && partnerCount >= 2;
  if (action.includes('double-penetration') || action.includes('dp-anal')) return enabled.has('group-play') && enabled.has('anal');
  if (action.includes('fisting')) return enabled.has('anal') && enabled.has('bdsm');
  if (action.includes('anal')) return enabled.has('anal');
  return true;
}
if (typeof module !== 'undefined' && module.exports) module.exports = { filterKinkActs, kinkActionAllowed };
if (typeof window !== 'undefined') {
  window.CarnalRouletteKinkFilter = filterKinkActs;
  window.CarnalRouletteKinkActionAllowed = kinkActionAllowed;
}
