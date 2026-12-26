// Avatars des trois robots, dessinés en SVG (80 × 80). Clé : place à la table.
const robotSvg = (() => {
  const EYES = "#101820";
  const DRAWINGS = {
    // Ouest : vert, un seul grand œil et un chapeau pointu.
    1: `<path fill="#e9f3ec" d="M40 3L52 22H28Z"/><path fill="#b9d8c4" d="M40 3L52 22H40Z"/>
      <rect x="4" y="38" width="72" height="18" rx="7" fill="#8cc7a0"/>
      <path fill="#4fae74" d="M22 21H58Q64 21 66 27L71 66Q72 75 63 75H17Q8 75 9 66L14 27Q16 21 22 21Z"/>
      <circle cx="40" cy="43" r="14" fill="${EYES}"/><circle cx="40" cy="43" r="8" fill="#8df0b2"/><circle cx="40" cy="43" r="4" fill="${EYES}"/>
      <circle cx="44" cy="39" r="2" fill="#ffffff"/>
      <rect x="31" y="63" width="18" height="4" rx="2" fill="${EYES}"/>`,
    // Nord : corail, visière lumineuse, antenne et bouche grillagée.
    2: `<path stroke="#e9d3cf" stroke-width="3" d="M40 8V20"/><circle cx="40" cy="6" r="5" fill="#f7d35c"/>
      <rect x="3" y="37" width="74" height="16" rx="4" fill="#efaaa0"/>
      <path fill="#d9695f" d="M25 18H55Q61 18 64 24L70 38V67Q70 75 62 75H18Q10 75 10 67V38L16 24Q19 18 25 18Z"/>
      <rect x="15" y="31" width="50" height="18" rx="7" fill="${EYES}"/><rect x="21" y="36" width="38" height="8" rx="4" fill="#ffb13d"/>
      <circle cx="31" cy="40" r="2.5" fill="#ffffff"/><circle cx="49" cy="40" r="2.5" fill="#ffffff"/>
      <rect x="25" y="57" width="30" height="10" rx="3" fill="${EYES}"/><path stroke="#f7e3df" stroke-width="2" d="M31 57V67M37 57V67M43 57V67M49 57V67"/>`,
    // Est : violet, deux yeux ronds, une ampoule et un sourire.
    3: `<rect x="32" y="3" width="16" height="15" rx="7" fill="#e6dcf7"/><rect x="28" y="16" width="24" height="5" rx="2" fill="#6d4ba3"/>
      <rect x="4" y="34" width="72" height="8" rx="3" fill="#c6b0ea"/><rect x="4" y="50" width="72" height="8" rx="3" fill="#c6b0ea"/>
      <rect x="10" y="20" width="60" height="55" rx="10" fill="#9168cf"/>
      <rect x="17" y="30" width="46" height="24" rx="12" fill="${EYES}"/>
      <circle cx="30" cy="42" r="6" fill="#56c4ff"/><circle cx="50" cy="42" r="6" fill="#56c4ff"/>
      <circle cx="32" cy="40" r="2" fill="#ffffff"/><circle cx="52" cy="40" r="2" fill="#ffffff"/>
      <path fill="none" stroke="${EYES}" stroke-width="3.5" stroke-linecap="round" d="M31 62Q40 69 49 62"/>`,
  };
  return (seat) => `<svg viewBox="0 0 80 80" aria-hidden="true">${DRAWINGS[seat]}</svg>`;
})();

// Cent prénoms parmi les plus donnés en Europe ces vingt dernières années.
// Sélection d'après les palmarès nationaux : il n'existe pas de classement européen officiel.
const ROBOT_NAMES = [
  "Emma", "Sofia", "Maria", "Anna", "Julia", "Olivia", "Mia", "Laura", "Sara", "Lucía", "Léa", "Chloé", "Alice",
  "Giulia", "Martina", "Aurora", "Hannah", "Lena", "Lina", "Marie", "Nina", "Elena", "Eva", "Ella", "Amelia",
  "Zuzanna", "Maja", "Zofia", "Charlotte", "Louise", "Camille", "Manon", "Inès", "Jade", "Clara", "Paula",
  "Carla", "Alba", "Nora", "Ida", "Freya", "Isabella", "Emily", "Sophie", "Lily", "Grace", "Amélie",
  "Matilde", "Beatriz", "Victoria", "Lucas", "Luca", "Noah", "Liam", "Leon", "Louis", "Hugo", "Jules",
  "Gabriel", "Adam", "Arthur", "Raphaël", "Nathan", "Léo", "Ethan", "Paul", "Jonas", "Finn", "Felix",
  "Maximilian", "Alexander", "Elias", "Ben", "Jakub", "Jan", "Antoni", "Szymon", "Filip", "David",
  "Daniel", "Martin", "Mateo", "Pablo", "Alejandro", "Diego", "Álvaro", "Francesco", "Alessandro",
  "Lorenzo", "Leonardo", "Matteo", "Andrea", "João", "Oliver", "Jack", "Harry", "George", "Thomas",
  "William", "Oscar",
];

// Prénom au hasard, différent de ceux déjà autour de la table.
function randomRobotName(taken) {
  const free = ROBOT_NAMES.filter((name) => !taken.includes(name));
  return free[Math.floor(Math.random() * free.length)];
}
