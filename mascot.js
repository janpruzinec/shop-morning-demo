/* Fennel - the Shop Morning mascot: a small fox shopkeeper in a green scarf.
 * Original artwork, inline SVG, colours come from CSS variables so it works in light and dark.
 * Mood: "calm" (soft smile) or "cheerful" (open smile, blush). */
(function (root) {
  'use strict';
  function svg(mood, label) {
    const cheer = mood === 'cheerful';
    const mouth = cheer
      ? '<path d="M52 85 Q60 96 68 85 Q60 88 52 85Z" fill="var(--fox-ink)"/><path d="M55 90 Q60 94 65 90 Q60 92 55 90Z" fill="var(--coral)"/>'
      : '<path d="M53 86 Q60 91 67 86" fill="none" stroke="var(--fox-ink)" stroke-width="2.4" stroke-linecap="round"/>';
    const blush = cheer ? '<ellipse cx="38" cy="78" rx="6" ry="3.4" fill="var(--blush)" opacity=".7"/><ellipse cx="82" cy="78" rx="6" ry="3.4" fill="var(--blush)" opacity=".7"/>' : '';
    const eyes = cheer
      ? '<path d="M40 66 Q46 58 52 66" fill="none" stroke="var(--fox-ink)" stroke-width="3" stroke-linecap="round"/><path d="M68 66 Q74 58 80 66" fill="none" stroke="var(--fox-ink)" stroke-width="3" stroke-linecap="round"/>'
      : '<g class="fox-eyes"><ellipse cx="46" cy="65" rx="3.6" ry="4.4" fill="var(--fox-ink)"/><ellipse cx="74" cy="65" rx="3.6" ry="4.4" fill="var(--fox-ink)"/><circle cx="47.3" cy="63.4" r="1.2" fill="#fff"/><circle cx="75.3" cy="63.4" r="1.2" fill="#fff"/></g>';
    return '<svg class="mascot-svg" viewBox="0 0 120 128" role="img" aria-label="' + (label || 'Fennel the fox, your shop morning guide') + '" xmlns="http://www.w3.org/2000/svg">' +
      '<ellipse cx="60" cy="122" rx="34" ry="4" fill="var(--ink)" opacity=".08"/>' +
      // tail
      '<path d="M96 108 Q122 100 114 70 Q108 92 90 98Z" fill="var(--fox)"/><path d="M114 70 Q119 78 116 86 Q110 80 112 72Z" fill="var(--cream-fox)"/>' +
      // ears
      '<path d="M22 56 L26 12 L56 36Z" fill="var(--fox)"/><path d="M98 56 L94 12 L64 36Z" fill="var(--fox)"/>' +
      '<path d="M29 44 L30 22 L45 36Z" fill="var(--ear-in)"/><path d="M91 44 L90 22 L75 36Z" fill="var(--ear-in)"/>' +
      // head
      '<path d="M16 62 Q16 28 60 28 Q104 28 104 62 Q104 86 60 108 Q16 86 16 62Z" fill="var(--fox)"/>' +
      // muzzle
      '<path d="M26 74 Q40 64 60 76 Q80 64 94 74 Q86 100 60 108 Q34 100 26 74Z" fill="var(--cream-fox)"/>' +
      eyes + blush +
      '<ellipse cx="60" cy="78" rx="5" ry="3.6" fill="var(--fox-ink)"/>' + mouth +
      // scarf
      '<path d="M30 100 Q60 118 90 100 L94 112 Q60 128 26 112Z" fill="var(--green)"/>' +
      '<path d="M70 112 L78 126 L90 122 L84 108Z" fill="var(--green)"/><path d="M72 118 L84 114" stroke="var(--coral)" stroke-width="2.4" stroke-linecap="round"/>' +
      '</svg>';
  }
  const api = { svg: svg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Mascot = api;
})(typeof window !== 'undefined' ? window : globalThis);
