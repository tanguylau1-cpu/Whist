// Interface et déroulement de la partie. Les règles sont dans moteur.js.
const USER = 0;
const NAMES = ["Vous", "Ouest", "Nord", "Est"];
// Durées en millisecondes
const THINK_DELAY = 900; // avant l'annonce d'un robot
const READ_DELAY = 2300; // pour lire cette annonce
const BOT_DELAY = 900;
const TRICK_DELAY = 1600;

const RANK_NAMES = { 11: "Valet", 12: "Dame", 13: "Roi", 14: "As" };
const SUIT_NAMES = { "♠": "pique", "♥": "cœur", "♣": "trèfle", "♦": "carreau" };
const BID_NAMES = {
  passe: "Passe",
  attendre: "J'attends",
  proposition: "Je propose",
  emballage: "Emballage",
  solo: "Solo",
  "petite-misere": "Petite misère",
  piccolo: "Piccolo",
  abondance: "Abondance",
  trou: "Trou",
  "trou-annonce": "Trou ! (3 as)",
  "grande-misere": "Grande misère",
  "misere-etalee": "Grande misère étalée",
  chelem: "Solo chelem",
};

const $ = (id) => document.getElementById(id);

// Vous donnez la première manche : vous parlez et jouez donc en dernier.
const state = { dealer: USER, points: [0, 0, 0, 0] };

const nameList = new Intl.ListFormat("fr", { type: "conjunction" });
const contractNames = (contract) => nameList.format(contract.seats.map((s) => NAMES[s]));
const isAttacker = (seat) => Boolean(state.contract) && state.contract.seats.includes(seat);

function bidText(bid) {
  const level = ["emballage", "solo", "abondance", "trou"].includes(bid.type) ? ` (${bid.level} plis)` : "";
  return `${BID_NAMES[bid.type]}${bid.suit ? ` ${bid.suit}` : ""}${level}`;
}

// --- Annonces ---------------------------------------------------------------

// Phrase expliquant l'annonce d'un robot.
function explainBid(seat, bid, raises) {
  const name = NAMES[seat];
  const partner = bid.seats && bid.seats.find((s) => s !== seat);
  const withPartner = partner === USER ? "vous" : NAMES[partner];
  const again = bid.seats && bid.seats.length > 1 ? "aussi " : "";
  switch (bid.type) {
    case "passe": return `${name} passe.`;
    case "attendre": return `${name} attend : il lui restera à emballer ou à passer.`;
    case "proposition": return `${name} propose ${bid.suit} et cherche un partenaire.`;
    case "emballage": return raises
      ? `${name} monte à ${bid.level} plis en ${bid.suit}, avec ${withPartner}.`
      : `${name} emballe ${bid.suit} avec ${withPartner} : ${bid.level} plis à faire à deux.`;
    case "trou": return `${name} choisit l'atout du trou : ${bid.suit}, ${bid.level} plis à faire avec ${withPartner}.`;
    case "piccolo": return `${name} annonce ${again}un piccolo : exactement 1 pli, seul.`;
    case "solo":
    case "abondance":
    case "chelem": return `${name} joue seul, ${BID_NAMES[bid.type].toLowerCase()} ${bid.suit} : ${bid.level} plis à faire.`;
    default: return `${name} annonce ${again}une ${BID_NAMES[bid.type].toLowerCase()} : ne prendre aucun pli.`;
  }
}

function explainTrou({ seats: [holder, partner], options }) {
  const who = holder === USER ? "Vous avez" : `${NAMES[holder]} a`;
  if (options.length === 1) {
    return `${who} les quatre as : trou ♥ avec ${partner === USER ? "vous" : NAMES[partner]}, 8 plis à faire.`;
  }
  return partner === USER
    ? `Trou ! ${who} trois as et vous avez le quatrième : choisissez l'atout.`
    : `Trou ! ${who} trois as. ${NAMES[partner]} a le quatrième et choisit l'atout.`;
}

function startHand() {
  const hands = Whist.deal();
  hands[USER].sort((a, b) =>
    Whist.SUITS.indexOf(a.suit) - Whist.SUITS.indexOf(b.suit) || b.rank - a.rank);
  const auction = Whist.createAuction(hands, state.dealer);
  Object.assign(state, {
    phase: "annonces",
    hands,
    auction,
    log: [], // { round, seat, bid } : toutes les annonces de la manche
    contract: null,
    turn: null,
    trick: [],
    seen: [],
    tricks: [0, 0, 0, 0],
    winners: [], // gagnant de chaque pli, dans l'ordre
  });
  $("next").hidden = true;
  setStatus("");

  const { trou } = auction;
  if (!trou) {
    nextBid();
    return;
  }
  setStatus(explainTrou(trou));
  state.log.push({ round: 0, seat: trou.seats[0], bid: { type: "trou-annonce" } });
  if (auction.high) state.log.push({ round: 0, seat: trou.seats[1], bid: auction.high });
  if (auction.choosingTrou && auction.turn === USER) {
    nextBid();
  } else {
    render();
    setTimeout(nextBid, READ_DELAY);
  }
}

function nextBid() {
  const { auction } = state;
  state.turn = auction.turn;
  if (auction.turn === null) {
    if (auction.high) endBidding(auction.high);
    else finish("Tout le monde passe : on redistribue.", "Nouvelle donne", state.dealer);
    return;
  }
  // La dernière annonce reste affichée pendant que le suivant réfléchit.
  if (auction.turn === USER && !auction.choosingTrou) {
    setStatus(`${$("status").textContent} À vous de parler.`.trim());
  }
  render();
  if (auction.turn === USER) return;
  setTimeout(() => {
    const seat = auction.turn;
    const raises = Boolean(auction.teams[seat]); // son emballage a été dépassé
    const bid = Whist.chooseBid(auction);
    placeBid(bid);
    setStatus(explainBid(seat, bid, raises));
    state.turn = null;
    render();
    setTimeout(nextBid, READ_DELAY);
  }, THINK_DELAY);
}

function placeBid(bid) {
  const { auction, log } = state;
  const seat = auction.turn;
  let round = 0;
  if (!auction.choosingTrou) {
    // Nouveau tour dès qu'on repasse par le premier joueur à parler.
    const order = (s) => (s - auction.first + 4) % 4;
    const last = log.filter((entry) => entry.round > 0).pop();
    round = !last ? 1 : order(seat) > order(last.seat) ? last.round : last.round + 1;
  }
  log.push({ round, seat, bid });
  Whist.applyBid(auction, bid);
}

function userBid(bid) {
  placeBid(bid);
  setStatus("");
  nextBid();
}

// Pause en fin d'annonces : la partie démarre quand vous êtes prêt.
function endBidding(contract) {
  state.contract = contract;
  state.phase = "bilan";
  const leader = Whist.firstLeader(contract, state.dealer);
  setStatus(`Annonces terminées. ${contractNames(contract)} : ${bidText(contract)}. `
    + `${leader === USER ? "Vous entamez." : `${NAMES[leader]} entame.`}`);
  render();
  showNext("Commencer à jouer", () => startPlay(contract));
}

// --- Jeu de la carte --------------------------------------------------------

function startPlay(contract) {
  $("next").hidden = true;
  state.turn = Whist.firstLeader(contract, state.dealer);
  if (contract.type === "petite-misere") {
    state.phase = "ecart";
    setStatus("Petite misère : choisissez une carte à écarter.");
    render();
    return;
  }
  state.phase = "jeu";
  nextTurn();
}

function discard(card) {
  state.hands = state.hands.map((hand, seat) => {
    const out = seat === USER ? card : Whist.chooseDiscard(hand, state.contract, seat);
    return hand.filter((c) => c !== out);
  });
  state.phase = "jeu";
  nextTurn();
}

function nextTurn() {
  if (state.turn === USER) {
    setStatus("À vous de jouer.");
  } else {
    setStatus(`${NAMES[state.turn]} joue…`);
    setTimeout(() => {
      const seat = state.turn;
      play(seat, Whist.chooseCard({
        hand: state.hands[seat],
        trick: state.trick,
        contract: state.contract,
        seat,
        tricks: state.tricks,
        seen: state.seen,
      }));
    }, BOT_DELAY);
  }
  render();
}

function play(seat, card) {
  state.hands[seat] = state.hands[seat].filter((c) => c !== card);
  state.trick.push({ seat, card });
  state.seen.push(card);

  if (state.trick.length < 4) {
    state.turn = Whist.nextSeat(seat);
    nextTurn();
    return;
  }

  const winner = Whist.winningPlay(state.trick, state.contract.suit).seat;
  state.tricks[winner]++;
  state.winners.push(winner);
  state.turn = winner;
  setStatus(winner === USER ? "Vous remportez le pli." : `${NAMES[winner]} remporte le pli.`);
  render();
  setTimeout(() => {
    state.trick = [];
    if (state.hands[USER].length === 0 || Whist.isLost(state.contract, state.tricks)) endHand();
    else nextTurn();
  }, TRICK_DELAY);
}

function endHand() {
  const { contract } = state;
  const { results, points } = Whist.score(contract, state.tricks);
  state.points = state.points.map((total, seat) => total + points[seat]);
  const outcomes = results.map(({ seats, made, won }) =>
    `${contractNames({ seats })} : contrat ${made ? "réussi" : "raté"} avec ${won} pli${won > 1 ? "s" : ""}.`);
  const mine = points[USER];
  const change = mine === 0
    ? "Votre score ne change pas."
    : `Vous ${mine > 0 ? "gagnez" : "perdez"} ${Math.abs(mine)} points.`;
  finish(
    `${bidText(contract)}. ${outcomes.join(" ")} ${change}`,
    "Manche suivante",
    Whist.nextSeat(state.dealer),
  );
}

function finish(message, label, nextDealer) {
  state.phase = "fin";
  state.turn = null;
  setStatus(message);
  render();
  showNext(label, () => {
    state.dealer = nextDealer;
    startHand();
  });
}

function showNext(label, action) {
  const next = $("next");
  next.textContent = label;
  next.hidden = false;
  next.focus();
  next.onclick = action;
}

// --- Affichage --------------------------------------------------------------

function setStatus(text) {
  setSuitText($("status"), text);
}

function element(tag, className, text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function cardElement(card, tag) {
  const node = element(tag, "card");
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

function renderTable() {
  const { auction, log } = state;
  const showsCards = Boolean(state.contract) && state.phase !== "bilan";
  const latest = log.length > 0 ? log[log.length - 1].seat : null;
  document.querySelector(".table").classList.toggle("bidding", !showsCards);
  const best = state.trick.length === 4 ? Whist.winningPlay(state.trick, state.contract.suit) : null;
  for (let seat = 0; seat < 4; seat++) {
    const points = state.points[seat];
    const name = element("span", "name",
      `${NAMES[seat]}${seat === state.dealer ? " (donneur)" : ""} · ${points} pt${Math.abs(points) > 1 ? "s" : ""}`);
    const played = state.trick.find((p) => p.seat === seat);
    // Les joueurs du contrat le plus fort affichent ce contrat.
    const leads = auction.high && auction.high.seats.includes(seat);
    const bid = leads ? auction.high : auction.last[seat];
    const slot = element("div", "slot");
    if (played) {
      const card = cardElement(played.card, "span");
      if (played === best) card.classList.add("winner");
      slot.append(card);
    } else if (showsCards) {
      slot.append(element("span", "card empty"));
    } else if (seat === state.turn) {
      slot.append(element("span", "bid", seat === USER ? "?" : "…"));
    } else if (bid) {
      const bubble = setSuitText(element("span", "bid"), bidText(bid));
      bubble.classList.toggle("passed", bid.type === "passe");
      bubble.classList.toggle("latest", seat === latest && state.phase === "annonces");
      slot.append(bubble);
    }
    $(`seat-${seat}`).replaceChildren(...(isAttacker(seat) ? [tricksElement(seat)] : []), name, slot);
    $(`seat-${seat}`).classList.toggle("active", seat === state.turn && state.trick.length < 4);
  }

  // Grande misère étalée : les mains des demandeurs sont visibles après le premier pli.
  const { contract } = state;
  const shown = contract && contract.type === "misere-etalee" && state.tricks.some((n) => n > 0)
    ? contract.seats.filter((seat) => seat !== USER)
    : [];
  $("exposed").replaceChildren(...shown.map((seat) => {
    const row = element("div", "exposed-hand");
    const cards = [...state.hands[seat]]
      .sort((a, b) => a.suit.localeCompare(b.suit) || a.rank - b.rank)
      .map((card) => cardElement(card, "span"));
    row.append(element("span", "name", NAMES[seat]), ...cards);
    return row;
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
      setSuitText(document.createElement("li"), `${NAMES[seat]} : ${bidText(bid)}`)));
    return [element("h3", "", round === 0 ? "Trou" : `Tour ${round}`), list];
  }));
  $("history").hidden = state.log.length === 0;
}

// Une ligne par type d'annonce ; plusieurs boutons s'il faut choisir la couleur.
function renderBids() {
  const speaking = state.phase === "annonces" && state.turn === USER;
  const rows = new Map();
  for (const bid of speaking ? Whist.bidOptions(state.auction) : []) {
    // Le nombre de plis exigé peut dépendre de la couleur : une ligne par niveau.
    const key = bid.type === "emballage" ? bid.type : `${bid.type} ${bid.level}`;
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(bid);
  }
  $("bids").hidden = !speaking;
  $("bids").replaceChildren(...[...rows.values()].map((bids) => {
    const { type } = bids[0];
    const row = element("div", "bid-row");
    const hasSuit = Boolean(bids[0].suit);
    if (hasSuit) {
      const label = type === "emballage" ? "Emballer" : BID_NAMES[type];
      const level = ["solo", "abondance", "trou"].includes(type) ? ` (${bids[0].level} plis)` : "";
      row.append(element("span", "", label + level));
    }
    for (const bid of bids) {
      let text = hasSuit ? bid.suit : BID_NAMES[type];
      if (Whist.isNoTrump(bid) && bid.seats.length > 1) text += " aussi";
      if (type === "emballage") {
        const partner = bid.seats.find((s) => s !== USER);
        text = `${bid.suit} avec ${NAMES[partner]} (${bid.level} plis)`;
      }
      const button = setSuitText(element("button", "bid-button"), text);
      button.type = "button";
      if (hasSuit && type !== "emballage") {
        button.setAttribute("aria-label", `${bidText(bid).replace(bid.suit, SUIT_NAMES[bid.suit])}`);
      }
      button.addEventListener("click", () => userBid(bid));
      row.append(button);
    }
    return row;
  }));
}

function renderHand() {
  const hand = state.hands[USER];
  const choosing = state.phase === "ecart" || (state.phase === "jeu" && state.turn === USER && state.trick.length < 4);
  const allowed = !choosing ? [] : state.phase === "ecart" ? hand : Whist.legalCards(hand, state.trick);
  $("hand").replaceChildren(...hand.map((card) => {
    const button = cardElement(card, "button");
    button.type = "button";
    button.disabled = !allowed.includes(card);
    button.addEventListener("click", () => (state.phase === "ecart" ? discard(card) : play(USER, card)));
    return button;
  }));
  $("hand").classList.toggle("waiting", !choosing);
}

startHand();
