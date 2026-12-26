// Affichage de la partie vue par un joueur, toujours assis en bas (place 0).
// Le déroulement est dans partie.js ; salon.js relie les deux.
const USER = 0;

const RANK_NAMES = { 11: "Valet", 12: "Dame", 13: "Roi", 14: "As" };
const SUIT_NAMES = { "♠": "pique", "♥": "cœur", "♣": "trèfle", "♦": "carreau" };

const $ = (id) => document.getElementById(id);

let state = null; // dernière vue reçue (voir viewFor dans partie.js)
let openMenu = null; // menu d'annonces ouvert
let sendAction = () => {}; // fourni par salon.js

const nameOf = (seat) => (seat === USER ? "Vous" : state.players[seat].name);
const contractNames = (contract) => nameList.format(contract.seats.map(nameOf));
const isAttacker = (seat) => Boolean(state.contract) && state.contract.seats.includes(seat);

// Affiche une nouvelle vue, en animant ce qui a changé depuis la précédente.
function showView(view) {
  const previous = state;
  const isNewHand = !previous || previous.handId !== view.handId;
  const played = !isNewHand && view.trick.length === previous.trick.length + 1
    ? view.trick[view.trick.length - 1]
    : null;
  const origin = played && playOrigin(played.seat, played.card);

  state = view;
  if (view.options.length === 0) openMenu = null;
  setSuitText($("status"), view.status);
  render();
  if (played) animatePlay(played.seat, origin);
  if (isNewHand && view.phase === "donne") animateDeal();
  renderNext(previous);
}

// Bouton sous le message, et panneau des points en fin de manche.
function renderNext(previous) {
  const { phase, isChief, scores } = state;
  const next = $("next");
  const isNew = !previous || previous.phase !== phase;
  next.hidden = true;
  if (scores) {
    // Si le panneau est fermé (touche Échap), ce bouton permet d'y revenir.
    next.textContent = "Voir les points";
    next.onclick = () => $("scores").showModal();
    next.hidden = false;
    renderScores();
    if (isNew && !$("scores").open) $("scores").showModal();
    return;
  }
  $("scores").close();
  if (isChief && (phase === "bilan" || phase === "fin")) {
    next.textContent = phase === "bilan" ? "Commencer à jouer" : "Nouvelle donne";
    next.onclick = () => sendAction({ type: "continue" });
    next.hidden = false;
    if (isNew) next.focus();
  }
}

$("next-hand").addEventListener("click", () => sendAction({ type: "continue" }));

// --- Animations -------------------------------------------------------------

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Amène une carte déjà affichée depuis le rectangle « from » jusqu'à sa place.
function fly(node, from, { delay = 0, turn = 0, opacity = 1 } = {}) {
  const to = node.getBoundingClientRect();
  const x = from.left + from.width / 2 - to.left - to.width / 2;
  const y = from.top + from.height / 2 - to.top - to.height / 2;
  node.animate([
    { transform: `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${from.width / to.width})`, opacity, zIndex: 2 },
    { opacity: 1, offset: 0.4 },
    { transform: "none", opacity: 1, zIndex: 2 },
  ], { duration: FLIGHT, delay, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)", fill: "backwards" });
}

// Vos cartes arrivent une par une depuis le donneur.
function animateDeal() {
  if (reducedMotion.matches) return;
  const cards = [...$("hand").children];
  const dealer = $(`seat-${state.dealer}`).getBoundingClientRect();
  const { width } = cards[0].getBoundingClientRect();
  const from = new DOMRect(
    dealer.left + dealer.width / 2 - width / 4, dealer.top + dealer.height / 2, width / 2, 0);
  cards.forEach((card, i) => fly(card, from, { delay: i * DEAL_STEP, turn: -25, opacity: 0 }));
}

// Point de départ d'une carte jouée : sa place dans la main si elle est visible,
// sinon l'avatar du robot. À lire avant le nouvel affichage.
function playOrigin(seat, card) {
  const visible = document.querySelector(`[data-card="${cardKey(card)}"]`);
  if (visible) return visible.getBoundingClientRect();
  const avatar = document.querySelector(`#seat-${seat} .avatar`).getBoundingClientRect();
  const width = avatar.width / 2;
  return new DOMRect(avatar.left + width / 2, avatar.top + avatar.height / 2, width, 0);
}

function animatePlay(seat, origin) {
  if (reducedMotion.matches) return;
  const turn = { 0: 0, 1: -30, 2: 20, 3: 30 }[seat];
  fly(document.querySelector(`#slot-${seat} .card`), origin, { turn, opacity: seat === USER ? 1 : 0 });
}

// --- Affichage --------------------------------------------------------------

function element(tag, className, text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function cardElement(card, tag) {
  const node = element(tag, "card");
  node.dataset.card = cardKey(card);
  node.innerHTML = cardSvg(card);
  node.setAttribute("aria-label", `${RANK_NAMES[card.rank] || card.rank} de ${SUIT_NAMES[card.suit]}`);
  if (tag !== "button") node.setAttribute("role", "img");
  return node;
}

// Écrit un texte en colorant les symboles rouges.
function setSuitText(node, text) {
  node.replaceChildren(...text.replace(/\uFE0E/g, "").split(/([♠♥♣♦])/).filter(Boolean).map((part) => {
    if (!Whist.SUITS.includes(part)) return part;
    // \uFE0E évite l'affichage en émoji sur mobile.
    return element("span", part === "♥" || part === "♦" ? "red" : "", `${part}\uFE0E`);
  }));
  return node;
}

function render() {
  renderContract();
  renderTable();
  renderLastTrick();
  renderBids();
  renderLog();
  renderHand();
}

function renderContract() {
  const contract = state.contract || state.auction.high;
  if (!contract) {
    $("contract").textContent = "Annonces en cours : aucun contrat";
    return;
  }
  const prefix = state.contract ? "" : "Contrat le plus fort : ";
  setSuitText($("contract"),
    `${prefix}${contractNames(contract)}, ${bidText(contract)}${contract.suit ? "" : ", sans atout"}`);
}

// Une boule par pli : verte en faveur du contrat, orange contre, grise à jouer.
function tricksElement(seat) {
  const { contract, winners, tricks } = state;
  const results = Whist.favourableTricks(contract, seat, winners);
  const total = contract.type === "petite-misere" ? 12 : 13; // une carte a été écartée
  const won = Whist.isNoTrump(contract) ? tricks[seat] : Whist.attackTricks(contract, tricks);
  const node = element("div", "tricks");
  node.setAttribute("role", "img");
  node.setAttribute("aria-label", `${won} plis remportés, objectif ${contract.level}, ${winners.length} joués sur ${total}`);
  for (let i = 0; i < total; i++) {
    node.append(element("span", `ball ${i >= results.length ? "" : results[i] ? "good" : "bad"}`));
  }
  node.append(element("span", "count", `${won}/${contract.level}`));
  return node;
}

// Avatar d'un vrai joueur : son initiale sur un disque de couleur.
function personElement(name, look) {
  return element("span", `person person-${look}`, [...name][0].toUpperCase());
}

function renderTable() {
  const { auction, log } = state;
  const playing = state.phase === "jeu" || state.phase === "ecart";
  const latest = log.length > 0 ? log[log.length - 1].seat : null;
  document.body.classList.toggle("playing", playing);
  const best = state.trick.length === 4 ? Whist.winningPlay(state.trick, state.contract.suit) : null;
  for (let seat = 0; seat < 4; seat++) {
    const played = state.trick.find((p) => p.seat === seat);
    const card = played && cardElement(played.card, "span");
    if (card && played === best) card.classList.add("winner");
    $(`slot-${seat}`).replaceChildren(...(card ? [card] : []));

    const name = element("div", "name", nameOf(seat));
    if (seat === state.dealer) name.append(element("span", "dealer", "donneur"));

    // Sous le nom : les plis du contrat, ou la dernière annonce.
    const details = element("div", "details");
    const leads = auction.high && auction.high.seats.includes(seat);
    const bid = leads ? auction.high : auction.last[seat];
    if (isAttacker(seat)) details.append(tricksElement(seat));
    if (!playing && !state.contract) {
      if (seat === state.turn) {
        if (seat !== USER) details.append(element("span", "bid", "…"));
      } else if (bid) {
        const bubble = setSuitText(element("span", "bid"), bidText(bid));
        bubble.classList.toggle("passed", bid.type === "passe");
        bubble.classList.toggle("latest", seat === latest);
        details.append(bubble);
      }
    }

    const parts = [name, details];
    if (seat !== USER) {
      const avatar = element("div", "avatar");
      const { name: player, robot, look } = state.players[seat];
      if (robot) {
        avatar.innerHTML = robotSvg(look);
      } else {
        avatar.append(personElement(player, look));
      }
      parts.unshift(avatar);
    }
    $(`seat-${seat}`).replaceChildren(...parts);
    $(`seat-${seat}`).classList.toggle("active", seat === state.turn && state.trick.length < 4);
  }

  $("exposed").replaceChildren(...state.exposed.map(({ seat, cards }) => {
    const row = element("div", "exposed-hand");
    row.append(element("span", "name", nameOf(seat)), ...[...cards]
      .sort((a, b) => a.suit.localeCompare(b.suit) || a.rank - b.rank)
      .map((card) => cardElement(card, "span")));
    return row;
  }));
}

// Tableau de fin de manche, du premier au dernier.
function renderScores() {
  const { result, points, totals } = state.scores;
  setSuitText($("scores-result"), result);
  const signed = (n) => (n > 0 ? `+${n}` : `${n}`).replace("-", "−");
  const ranking = [0, 1, 2, 3].sort((a, b) => totals[b] - totals[a]);
  $("next-hand").hidden = !state.isChief;
  $("scores-wait").hidden = state.isChief;
  $("scores-rows").replaceChildren(...ranking.map((seat) => {
    const row = element("tr", seat === USER ? "you" : "");
    const player = element("th", "", nameOf(seat));
    player.scope = "row";
    const change = element("td", points[seat] > 0 ? "gain" : points[seat] < 0 ? "loss" : "", signed(points[seat]));
    row.append(player, change, element("td", "total", signed(totals[seat])));
    return row;
  }));
}

// Cartes du pli précédent, dans l'ordre où elles ont été jouées.
function renderLastTrick() {
  const { lastTrick } = state;
  $("last-trick").hidden = !lastTrick;
  if (!lastTrick) return;
  const best = Whist.winningPlay(lastTrick, state.contract.suit);
  $("last-trick").firstElementChild.textContent = `Dernier pli : ${nameOf(best.seat)}`;
  $("last-cards").replaceChildren(...lastTrick.map((played) => {
    const item = element("div", "last-play");
    const card = cardElement(played.card, "span");
    if (played === best) card.classList.add("winner");
    item.append(card, element("span", "", nameOf(played.seat)));
    return item;
  }));
}

// Historique des annonces, tour par tour.
function renderLog() {
  const rounds = new Map();
  for (const entry of state.log) {
    if (!rounds.has(entry.round)) rounds.set(entry.round, []);
    rounds.get(entry.round).push(entry);
  }
  $("log").replaceChildren(...[...rounds].flatMap(([round, entries]) => {
    const list = document.createElement("ul");
    list.append(...entries.map(({ seat, bid }) =>
      setSuitText(document.createElement("li"), `${nameOf(seat)} : ${bidText(bid)}`)));
    return [element("h3", "", round === 0 ? "Trou" : `Tour ${round}`), list];
  }));
  $("history").hidden = state.log.length === 0;
  $("log").scrollTop = $("log").scrollHeight;
}

// Annonces regroupées en menus ; les autres (passer, emballer…) sont directes.
const BID_MENUS = [
  { label: "Je propose…", types: ["proposition"] },
  { label: "Solo…", types: ["solo"] },
  { label: "Misère…", types: ["petite-misere", "piccolo", "grande-misere", "misere-etalee"] },
  { label: "Abondance…", types: ["abondance"] },
  { label: "Chelem…", types: ["chelem"] },
];

function bidButton(bid, text) {
  const button = setSuitText(element("button", "bid-button"), text);
  button.type = "button";
  button.addEventListener("click", () => {
    openMenu = null;
    sendAction({ type: "bid", key: bid.key });
  });
  return button;
}

function renderBids() {
  const speaking = state.phase === "annonces" && state.turn === USER;
  const { options } = state;
  $("bids").hidden = !speaking;

  const main = element("div", "bid-row main");
  const direct = options.filter((bid) => !BID_MENUS.some((menu) => menu.types.includes(bid.type)));
  main.append(...direct.map((bid) => {
    const partner = bid.seats && bid.seats.find((s) => s !== USER);
    return bidButton(bid, bid.type === "emballage"
      ? `Emballer ${bid.suit} avec ${nameOf(partner)} (${bid.level} plis)`
      : bidText(bid));
  }));
  const menus = BID_MENUS.filter(({ types }) => options.some((bid) => types.includes(bid.type)));
  main.append(...menus.map((menu) => {
    const button = element("button", "bid-button menu", menu.label);
    button.type = "button";
    button.setAttribute("aria-expanded", openMenu === menu);
    button.addEventListener("click", () => {
      const index = [...main.children].indexOf(button);
      openMenu = openMenu === menu ? null : menu;
      renderBids();
      $("bids").lastElementChild.children[index].focus();
    });
    return button;
  }));

  // Le nombre de plis exigé peut dépendre de la couleur : une ligne par niveau.
  const rows = new Map();
  for (const bid of options.filter(({ type }) => menus.includes(openMenu) && openMenu.types.includes(type))) {
    const key = bid.suit ? bid.level : "sans atout";
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(bid);
  }
  const submenu = [...rows.values()].map((bids) => {
    const row = element("div", "bid-row submenu");
    const [{ type, suit, level }] = bids;
    if (suit) row.append(element("span", "", BID_NAMES[type] + (level ? ` (${level} plis)` : "")));
    row.append(...bids.map((bid) => {
      const together = !bid.suit && bid.seats.length > 1 ? " aussi" : "";
      const button = bidButton(bid, bid.suit || BID_NAMES[bid.type] + together);
      if (bid.suit) button.setAttribute("aria-label", bidText(bid).replace(bid.suit, SUIT_NAMES[bid.suit]));
      return button;
    }));
    return row;
  });
  $("bids").replaceChildren(...submenu, main);
}

function renderHand() {
  const { hand, allowed } = state;
  $("hand").replaceChildren(...hand.map((card) => {
    const button = cardElement(card, "button");
    button.type = "button";
    button.disabled = !allowed.includes(cardKey(card));
    button.addEventListener("click", () => sendAction({ type: "card", key: cardKey(card) }));
    return button;
  }));
  $("hand").classList.toggle("waiting", allowed.length === 0);
}

// L'historique masquerait la table sur un petit écran : il y reste replié.
$("history").open = window.matchMedia("(min-width: 60rem)").matches;
