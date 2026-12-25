// Dessin des cartes en SVG (100 × 140), comme dans un jeu classique.
const cardSvg = (() => {
  const LABELS = { 11: "V", 12: "D", 13: "R", 14: "A" };
  const RED = "#c1272d";
  const BLACK = "#1b1b1f";
  const GOLD = "#e3b23c";

  // Symboles dessinés dans un carré de 24 × 24.
  const SHAPES = {
    "♥": "M12 21.5C5 15.5 2 12 2 7.8A5.2 5.2 0 0 1 12 5.6A5.2 5.2 0 0 1 22 7.8C22 12 19 15.5 12 21.5Z",
    "♦": "M12 1.5L20 12L12 22.5L4 12Z",
    "♠": "M12 1.5C16.5 7 22 10.5 22 15A4.8 4.8 0 0 1 13.2 17.4C13.4 19.8 14.4 21.4 16.5 22.5H7.5C9.6 21.4 10.6 19.8 10.8 17.4A4.8 4.8 0 0 1 2 15C2 10.5 7.5 7 12 1.5Z",
    "♣": "M12 1.5A5 5 0 0 1 16 9.5A5 5 0 1 1 13.2 16.6C13.4 19.6 14.4 21.4 16.5 22.5H7.5C9.6 21.4 10.6 19.6 10.8 16.6A5 5 0 1 1 8 9.5A5 5 0 0 1 12 1.5Z",
  };

  // Position des symboles : colonnes gauche, centre, droite.
  const [L, C, R] = [35, 50, 65];
  const SIDES = (...rows) => rows.flatMap((y) => [[L, y], [R, y]]);
  const PIPS = {
    2: [[C, 27], [C, 113]],
    3: [[C, 27], [C, 70], [C, 113]],
    4: SIDES(27, 113),
    5: [...SIDES(27, 113), [C, 70]],
    6: SIDES(27, 70, 113),
    7: [...SIDES(27, 70, 113), [C, 48.5]],
    8: [...SIDES(27, 70, 113), [C, 48.5], [C, 91.5]],
    9: [...SIDES(27, 55.7, 84.3, 113), [C, 70]],
    10: [...SIDES(27, 55.7, 84.3, 113), [C, 41.3], [C, 98.7]],
  };

  const colorOf = (suit) => (suit === "♥" || suit === "♦" ? RED : BLACK);

  function pip(suit, x, y, size) {
    const turn = y > 70 ? ` rotate(180 ${x} ${y})` : "";
    return `<path fill="${colorOf(suit)}" d="${SHAPES[suit]}" transform="${turn} translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})"/>`;
  }

  // Demi-personnage, ensuite répété tête en bas.
  function halfFigure(rank, suit) {
    const isRed = colorOf(suit) === RED;
    const main = isRed ? "#c1272d" : "#27478f";
    const accent = isRed ? "#27478f" : "#c1272d";
    const hair = isRed ? "#b9772f" : "#4a3222";
    const headgear = {
      11: `<path fill="${main}" d="M35 31Q34 19 50 19Q67 19 65 31Z"/><path fill="${GOLD}" d="M35 28H65V32H35Z"/><path fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" d="M60 22Q68 15 73 24"/>`,
      12: `<path fill="${GOLD}" d="M39 30L37 20L44 25L50 17L56 25L63 20L61 30Z"/><circle cx="50" cy="26" r="1.8" fill="${accent}"/>`,
      13: `<path fill="${GOLD}" d="M37 31L35 17L43 24L50 14L57 24L65 17L63 31Z"/><path fill="${accent}" d="M37.5 27H62.5V30H37.5Z"/>`,
    }[rank];
    const hairShape = rank === 12
      ? `<path fill="${hair}" d="M36 58Q33 26 50 26Q67 26 64 58Z"/>`
      : `<path fill="${hair}" d="M38 49Q35 27 50 27Q65 27 62 49Z"/>`;
    const beard = rank === 13
      ? `<path fill="${hair}" d="M41 41Q41 59 50 61Q59 59 59 41Q55 46 50 46Q45 46 41 41Z"/>`
      : "";
    return `${hairShape}
      <path fill="${main}" d="M23 70Q25 54 50 54Q75 54 77 70Z"/>
      <path fill="${accent}" d="M29 70L37 56L43 55L40 70ZM71 70L63 56L57 55L60 70Z"/>
      <path fill="${GOLD}" d="M42 54L50 69L58 54Z"/>
      <ellipse cx="50" cy="41" rx="9" ry="11.5" fill="#f6d7b8"/>
      ${beard}
      <circle cx="46.5" cy="39" r="1.2"/><circle cx="53.5" cy="39" r="1.2"/>
      <path fill="none" stroke="#a5382f" stroke-width="1.4" stroke-linecap="round" d="M47.5 48.5Q50 50 52.5 48.5"/>
      ${headgear}${pip(suit, 30, 22, 11)}`;
  }

  function center({ rank, suit }) {
    if (rank === 14) return pip(suit, 50, 70, 46);
    if (rank <= 10) return PIPS[rank].map(([x, y]) => pip(suit, x, y, 18)).join("");
    const half = halfFigure(rank, suit);
    return `<rect x="22" y="12" width="56" height="116" fill="#fdf6e0" stroke="${colorOf(suit)}"/>
      ${half}<g transform="rotate(180 50 70)">${half}</g>`;
  }

  return (card) => {
    const corner = `<text x="11" y="19" text-anchor="middle" font-size="17" font-weight="700"
      font-family="Arial, sans-serif" letter-spacing="-1" fill="${colorOf(card.suit)}">${LABELS[card.rank] || card.rank}</text>
      ${pip(card.suit, 11, 28, 12)}`;
    return `<svg viewBox="0 0 100 140" aria-hidden="true">
      ${center(card)}${corner}<g transform="rotate(180 50 70)">${corner}</g></svg>`;
  };
})();
