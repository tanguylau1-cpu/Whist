// Dessin des cartes en SVG (100 × 140) : la couleur au centre, la valeur dans deux coins.
const cardSvg = (() => {
  const LABELS = { 11: "V", 12: "D", 13: "R", 14: "A" };
  const RED = "#c8202f";
  const BLACK = "#17171b";

  // Symboles dessinés dans un carré de 24 × 24.
  const SHAPES = {
    "♥": "M12 22.5C10.2 18.2 2 13.6 2 7.4C2 4 4.3 1.8 7 1.8C9.6 1.8 11.4 3.6 12 6.2C12.6 3.6 14.4 1.8 17 1.8C19.7 1.8 22 4 22 7.4C22 13.6 13.8 18.2 12 22.5Z",
    "♦": "M12 1C14.2 5 17.2 8.8 20.6 12C17.2 15.2 14.2 19 12 23C9.8 19 6.8 15.2 3.4 12C6.8 8.8 9.8 5 12 1Z",
    "♠": "M12 1C13.6 5.6 22 9.8 22 15.2C22 18 20 19.8 17.6 19.8C15.4 19.8 13.6 18.6 12.8 16.6C12.9 19.6 14 21.8 16.4 23H7.6C10 21.8 11.1 19.6 11.2 16.6C10.4 18.6 8.6 19.8 6.4 19.8C4 19.8 2 18 2 15.2C2 9.8 10.4 5.6 12 1Z",
    "♣": "M12 1A5 5 0 0 1 15.4 9.7C14.6 10.5 14 11.2 13.7 12C14.5 11.2 15.7 10.6 17.3 10.6A4.9 4.9 0 1 1 12.8 16.4C12.9 19.5 14 21.8 16.4 23H7.6C10 21.8 11.1 19.5 11.2 16.4A4.9 4.9 0 1 1 6.7 10.6C8.3 10.6 9.5 11.2 10.3 12C10 11.2 9.4 10.5 8.6 9.7A5 5 0 0 1 12 1Z",
  };

  return ({ rank, suit }) => {
    const color = suit === "♥" || suit === "♦" ? RED : BLACK;
    // Le 10 est resserré pour tenir dans le coin.
    const narrow = rank === 10 ? ' textLength="25" lengthAdjust="spacingAndGlyphs"' : "";
    const value = `<text x="17" y="30" text-anchor="middle" font-size="32" font-weight="700"
      font-family="Arial, Helvetica, sans-serif"${narrow}>${LABELS[rank] || rank}</text>`;
    return `<svg viewBox="0 0 100 140" aria-hidden="true"><g fill="${color}">
      <path d="${SHAPES[suit]}" transform="translate(26 46) scale(2)"/>
      ${value}<g transform="rotate(180 50 70)">${value}</g></g></svg>`;
  };
})();
