// The Yule Goat and the Yule Cat as inline SVG, with moods.
// Drawn to match the "Break the Goat" design canvas (Goat.dc.html and YuleCat.dc.html).
// All markup here is static: no user text ever goes into these strings.

(function () {
  const GOAT_MOODS = {
    grumpy: { brows: 'M76 64 L96 72 M124 64 L104 72', mouth: 'M91 118 Q100 112 109 118', fill: 'none', px: 0, py: 80, lid: 0, cheek: 0, steam: 0, tear: 0, label: 'The Yule Goat, looking grumpy' },
    smug: { brows: 'M79 70 L96 70 M104 62 Q114 55 124 60', mouth: 'M90 115 Q102 122 112 111', fill: 'none', px: 3, py: 81, lid: 1, cheek: 0, steam: 0, tear: 0, label: 'The Yule Goat, looking smug' },
    furious: { brows: 'M74 60 L98 74 M126 60 L102 74', mouth: 'M89 120 Q100 103 111 120 Z', fill: '#5A2A12', px: 0, py: 79, lid: 0, cheek: 1, steam: 1, tear: 0, label: 'The Yule Goat, furious' },
    defeated: { brows: 'M78 72 L96 64 M122 72 L104 64', mouth: 'M90 118 Q95 114 100 118 Q105 122 110 118', fill: 'none', px: 0, py: 83, lid: 0, cheek: 0, steam: 0, tear: 1, label: 'The Yule Goat, defeated' },
  };

  const CAT_MOODS = {
    watching: { open: 1, happy: 0, watch: 1, eat: 0, label: 'The Yule Cat, watching closely' },
    eating: { open: 0, happy: 1, watch: 0, eat: 1, label: 'The Yule Cat, eating a message' },
    pleased: { open: 0, happy: 1, watch: 1, eat: 0, label: 'The Yule Cat, looking pleased' },
  };

  function svgOpen(size, label, decorative) {
    const a11y = decorative ? 'aria-hidden="true" focusable="false"' : `role="img" aria-label="${label}"`;
    return `<svg viewBox="0 0 200 220" width="${size}" height="${Math.round(size * 1.1)}" ${a11y} style="display:block">`;
  }

  function goat(mood = 'grumpy', size = 200, decorative = false) {
    const m = GOAT_MOODS[mood] || GOAT_MOODS.grumpy;
    return `${svgOpen(size, m.label, decorative)}
  <path d="M40 22 q6 -9 12 0 q6 -9 12 0" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="${m.steam}"/>
  <path d="M136 22 q6 -9 12 0 q6 -9 12 0" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="${m.steam}"/>
  <g fill="#D9A441" stroke="#7A4E14" stroke-width="2">
    <rect x="64" y="174" width="15" height="40" rx="5"/><rect x="86" y="182" width="13" height="32" rx="5"/>
    <rect x="101" y="182" width="13" height="32" rx="5"/><rect x="121" y="174" width="15" height="40" rx="5"/>
  </g>
  <g fill="#C8202F"><rect x="64" y="196" width="15" height="5"/><rect x="121" y="196" width="15" height="5"/></g>
  <ellipse cx="100" cy="160" rx="56" ry="32" fill="#E2B04A" stroke="#7A4E14" stroke-width="2"/>
  <path d="M58 152 Q100 143 142 152 M56 166 Q100 157 144 166 M64 180 Q100 173 136 180" fill="none" stroke="#B98326" stroke-width="2"/>
  <path d="M76 131 Q71 160 78 190 M124 131 Q129 160 122 190" fill="none" stroke="#C8202F" stroke-width="7"/>
  <path d="M84 56 C 66 18, 18 26, 28 62 C 34 82, 60 76, 54 60" fill="none" stroke="#9C6C1C" stroke-width="15" stroke-linecap="round"/>
  <path d="M84 56 C 66 18, 18 26, 28 62 C 34 82, 60 76, 54 60" fill="none" stroke="#D9A441" stroke-width="8" stroke-linecap="round"/>
  <path d="M116 56 C 134 18, 182 26, 172 62 C 166 82, 140 76, 146 60" fill="none" stroke="#9C6C1C" stroke-width="15" stroke-linecap="round"/>
  <path d="M116 56 C 134 18, 182 26, 172 62 C 166 82, 140 76, 146 60" fill="none" stroke="#D9A441" stroke-width="8" stroke-linecap="round"/>
  <path d="M44 30 l6 8 M156 30 l-6 8" stroke="#C8202F" stroke-width="6" stroke-linecap="round"/>
  <ellipse cx="60" cy="78" rx="21" ry="8" transform="rotate(-18 60 78)" fill="#E2B04A" stroke="#7A4E14" stroke-width="2"/>
  <ellipse cx="140" cy="78" rx="21" ry="8" transform="rotate(18 140 78)" fill="#E2B04A" stroke="#7A4E14" stroke-width="2"/>
  <path d="M91 124 L100 142 L109 124 Z" fill="#D9A441" stroke="#7A4E14" stroke-width="2"/>
  <path d="M76 58 Q100 42 124 58 L122 104 Q118 126 100 128 Q82 126 78 104 Z" fill="#EBBE57" stroke="#7A4E14" stroke-width="2"/>
  <path d="M90 51 L88 68 M100 47 L100 64 M110 51 L112 68" fill="none" stroke="#C9922E" stroke-width="1.6"/>
  <circle cx="80" cy="97" r="6" fill="#E8574F" opacity="${m.cheek}"/><circle cx="120" cy="97" r="6" fill="#E8574F" opacity="${m.cheek}"/>
  <ellipse cx="100" cy="111" rx="19" ry="13" fill="#D9A441" stroke="#7A4E14" stroke-width="2"/>
  <ellipse cx="94" cy="105" rx="2.2" ry="1.6" fill="#5A3A12"/><ellipse cx="106" cy="105" rx="2.2" ry="1.6" fill="#5A3A12"/>
  <path d="${m.mouth}" fill="${m.fill}" stroke="#5A2A12" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <ellipse cx="88" cy="79" rx="7.5" ry="8.5" fill="#FFFFFF" stroke="#5A3A12" stroke-width="1.5"/>
  <ellipse cx="112" cy="79" rx="7.5" ry="8.5" fill="#FFFFFF" stroke="#5A3A12" stroke-width="1.5"/>
  <circle cx="${88 + m.px}" cy="${m.py}" r="3.4" fill="#1E1408"/><circle cx="${112 + m.px}" cy="${m.py}" r="3.4" fill="#1E1408"/>
  <path d="M80.5 79 A7.5 8.5 0 0 1 95.5 79 Z M104.5 79 A7.5 8.5 0 0 1 119.5 79 Z" fill="#EBBE57" stroke="#5A3A12" stroke-width="1.5" opacity="${m.lid}"/>
  <path d="${m.brows}" fill="none" stroke="#5A3A12" stroke-width="5" stroke-linecap="round"/>
  <path d="M83 90 q-4 8 0 11 q4 -3 0 -11 Z" fill="#7EC8F0" opacity="${m.tear}"/>
  <path d="M100 150 L84 142 L84 158 Z M100 150 L116 142 L116 158 Z" fill="#C8202F" stroke="#7A1018" stroke-width="1.5"/>
  <circle cx="100" cy="150" r="4.5" fill="#E23B48" stroke="#7A1018" stroke-width="1.5"/>
</svg>`;
  }

  function cat(mood = 'watching', size = 200, decorative = false) {
    const m = CAT_MOODS[mood] || CAT_MOODS.watching;
    return `${svgOpen(size, m.label, decorative)}
  <path d="M146 200 C 198 196, 196 128, 166 118" fill="none" stroke="#0B0D14" stroke-width="18" stroke-linecap="round"/>
  <path d="M146 200 C 198 196, 196 128, 166 118" fill="none" stroke="#1F2433" stroke-width="13" stroke-linecap="round"/>
  <path d="M54 212 C 42 162, 62 112, 100 110 C 138 112, 158 162, 146 212 Z" fill="#1F2433" stroke="#0B0D14" stroke-width="2.5"/>
  <path d="M78 150 Q 100 140 122 150 M74 172 Q 100 162 126 172" fill="none" stroke="#2F3549" stroke-width="3"/>
  <ellipse cx="78" cy="210" rx="17" ry="8" fill="#2A3042" stroke="#0B0D14" stroke-width="2"/>
  <ellipse cx="122" cy="210" rx="17" ry="8" fill="#2A3042" stroke="#0B0D14" stroke-width="2"/>
  <path d="M62 60 L56 14 L94 40 Z" fill="#1F2433" stroke="#0B0D14" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M138 60 L144 14 L106 40 Z" fill="#1F2433" stroke="#0B0D14" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M66 50 L63 27 L84 41 Z M134 50 L137 27 L116 41 Z" fill="#4A2E3A"/>
  <circle cx="100" cy="80" r="47" fill="#1F2433" stroke="#0B0D14" stroke-width="2.5"/>
  <g opacity="${m.open}">
    <path d="M67 76 Q82 64 97 76 Q82 86 67 76 Z" fill="#F7C844" stroke="#0B0D14" stroke-width="1.5"/>
    <path d="M103 76 Q118 64 133 76 Q118 86 103 76 Z" fill="#F7C844" stroke="#0B0D14" stroke-width="1.5"/>
    <ellipse cx="82" cy="76" rx="2" ry="7" fill="#0B0D14"/><ellipse cx="118" cy="76" rx="2" ry="7" fill="#0B0D14"/>
    <path d="M64 66 L90 70 M136 66 L110 70" stroke="#0B0D14" stroke-width="4" stroke-linecap="round"/>
  </g>
  <path d="M69 78 Q82 68 95 78 M105 78 Q118 68 131 78" fill="none" stroke="#F7C844" stroke-width="4" stroke-linecap="round" opacity="${m.happy}"/>
  <path d="M95 92 L105 92 L100 98 Z" fill="#C86B7A"/>
  <path d="M100 98 Q94 105 87 101 M100 98 Q106 105 113 101" fill="none" stroke="#8A8FA3" stroke-width="2" stroke-linecap="round" opacity="${m.watch}"/>
  <g opacity="${m.eat}">
    <ellipse cx="100" cy="110" rx="17" ry="12" fill="#3A1420" stroke="#0B0D14" stroke-width="2"/>
    <path d="M89 101 L92 108 L95 101 Z M105 101 L108 108 L111 101 Z" fill="#FFFFFF"/>
    <g transform="rotate(-14 110 116)">
      <path d="M92 108 L130 108 L130 128 L124 124 L118 129 L112 124 L106 129 L100 124 L92 128 Z" fill="#FFF6E5" stroke="#6B5238" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M98 114 L124 114 M98 119 L118 119" stroke="#B9A68A" stroke-width="2" stroke-linecap="round"/>
    </g>
  </g>
  <path d="M70 96 L34 88 M70 101 L32 102 M130 96 L166 88 M130 101 L168 102" stroke="#8A8FA3" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M62 122 Q100 140 138 122" fill="none" stroke="#C8202F" stroke-width="9" stroke-linecap="round"/>
  <circle cx="100" cy="136" r="7" fill="#F4C15D" stroke="#8A5A0B" stroke-width="2"/>
  <path d="M97 138 L103 138" stroke="#8A5A0B" stroke-width="1.6" stroke-linecap="round"/>
</svg>`;
  }

  // The Tomte: a stern little Swedish farm gnome who guards the goat's door.
  const TOMTE_MOODS = {
    guarding: { brows: 'M72 116 Q84 110 94 116 M106 116 Q116 110 128 116', mitten: 0, cheeks: 0, mouth: 0, label: 'The Tomte, guarding the door' },
    stop: { brows: 'M72 110 L95 119 M128 110 L105 119', mitten: 1, cheeks: 1, mouth: 1, label: 'The Tomte, stopping a message' },
    sleepy: { brows: 'M72 119 Q84 122 94 119 M106 119 Q116 122 128 119', mitten: 0, cheeks: 0, mouth: 0, label: 'The Tomte, looking sleepy' },
  };

  function tomte(mood = 'guarding', size = 200, decorative = false) {
    const m = TOMTE_MOODS[mood] || TOMTE_MOODS.guarding;
    return `${svgOpen(size, m.label, decorative)}
  <ellipse cx="78" cy="212" rx="20" ry="8" fill="#3B2A20" stroke="#1E140E" stroke-width="2"/>
  <ellipse cx="122" cy="212" rx="20" ry="8" fill="#3B2A20" stroke="#1E140E" stroke-width="2"/>
  <path d="M52 206 C 50 160, 66 136, 100 134 C 134 136, 150 160, 148 206 Z" fill="#6F7A8C" stroke="#2E3440" stroke-width="2.5"/>
  <path d="M60 186 L140 186" stroke="#4B5466" stroke-width="5"/>
  <path d="M52 170 Q 38 182 46 200" fill="none" stroke="#6F7A8C" stroke-width="14" stroke-linecap="round"/>
  <g opacity="${1 - m.mitten}">
    <path d="M148 170 Q 162 182 154 200" fill="none" stroke="#6F7A8C" stroke-width="14" stroke-linecap="round"/>
    <circle cx="153" cy="202" r="9" fill="#C8202F" stroke="#7A1018" stroke-width="2"/>
  </g>
  <circle cx="46" cy="202" r="9" fill="#C8202F" stroke="#7A1018" stroke-width="2"/>
  <g opacity="${m.mitten}">
    <path d="M146 168 Q 166 150 168 124" fill="none" stroke="#6F7A8C" stroke-width="14" stroke-linecap="round"/>
    <path d="M158 122 Q 156 100 170 100 Q 184 100 182 122 L 180 132 Q 170 138 160 132 Z" fill="#C8202F" stroke="#7A1018" stroke-width="2"/>
    <path d="M158 116 Q 148 112 150 104 Q 154 98 160 106" fill="#C8202F" stroke="#7A1018" stroke-width="2"/>
    <path d="M161 128 L 180 128" stroke="#F4D7A8" stroke-width="3"/>
  </g>
  <path d="M60 128 C 52 160, 74 196, 100 200 C 126 196, 148 160, 140 128 Z" fill="#F7F4EE" stroke="#B9B3A8" stroke-width="2"/>
  <path d="M74 150 Q 84 160 80 176 M100 150 L100 186 M126 150 Q 116 160 120 176" fill="none" stroke="#D9D3C8" stroke-width="2"/>
  <circle cx="74" cy="128" r="7" fill="#E8574F" opacity="${m.cheeks * 0.8}"/>
  <circle cx="126" cy="128" r="7" fill="#E8574F" opacity="${m.cheeks * 0.8}"/>
  <path d="M64 124 Q 100 112 136 124 Q 132 142 100 144 Q 68 142 64 124 Z" fill="#F7F4EE" stroke="#B9B3A8" stroke-width="2"/>
  <path d="M90 140 Q 100 134 110 140" fill="none" stroke="#7A3A2A" stroke-width="3" stroke-linecap="round" opacity="${m.mouth}"/>
  <circle cx="100" cy="124" r="11" fill="#F0A98F" stroke="#B5684F" stroke-width="2"/>
  <path d="M100 6 C 112 40, 146 80, 152 112 Q 100 122 48 112 C 56 76, 86 44, 100 6 Z" fill="#C8202F" stroke="#7A1018" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M100 6 C 96 30, 80 56, 70 76" fill="none" stroke="#E23B48" stroke-width="4" stroke-linecap="round"/>
  <path d="M46 110 Q 100 124 154 110 L 154 118 Q 100 132 46 118 Z" fill="#A3182A" stroke="#7A1018" stroke-width="2"/>
  <path d="${m.brows}" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round"/>
  <path d="${m.brows}" fill="none" stroke="#B9B3A8" stroke-width="1" stroke-linecap="round" opacity=".6"/>
</svg>`;
  }

  window.Characters = { goat, cat, tomte };
})();
