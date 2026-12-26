// Déroulement d'une partie, sans affichage. Les règles sont dans moteur.js.
// Tourne une seule fois : chez le joueur seul, ou chez le chef du salon, qui
// envoie ensuite à chaque joueur uniquement ce qu'il a le droit de voir.

// Durées en millisecondes
const THINK_DELAY = 900; // avant l'annonce d'un robot
const READ_DELAY = 2300; // pour lire cette annonce
const BOT_DELAY = 900;
const TRICK_DELAY = 1600;
const DEAL_STEP = 130; // entre deux cartes distribuées
const FLIGHT = 450; // trajet d'une carte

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

function bidText(bid) {
  const level = ["emballage", "solo", "abondance", "trou"].includes(bid.type) ? ` (${bid.level} plis)` : "";
  return `${BID_NAMES[bid.type]}${bid.suit ? ` ${bid.suit}` : ""}${level}`;
}

const cardKey = (card) => `${card.rank}${card.suit}`;
const bidKey = (bid) => `${bid.type}|${bid.suit || ""}|${bid.seats ? bid.seats.join("") : ""}`;
const nameList = new Intl.ListFormat("fr", { type: "conjunction" });

// players : quatre { name, robot }. Le joueur 0 est le chef : lui seul fait avancer
// la partie entre deux manches. onChange est appelé après chaque changement.
function createGame({ players, onChange, dealTime = 13 * DEAL_STEP + FLIGHT }) {
  const CHIEF = 0;
  const SEATS = [0, 1, 2, 3];
  let handCount = 0;
  let timer = null;
  let state = null;
  let points = [0, 0, 0, 0];
  let dealer = CHIEF; // le chef donne en premier : il parle et joue donc en dernier

  // Une seule action est en attente à la fois.
  function later(action, delay) {
    clearTimeout(timer);
    timer = setTimeout(action, delay);
  }

  // Les messages dépendent du joueur qui les lit : status est une fonction de sa place.
  const nameFor = (seat, me) => (seat === me ? "Vous" : players[seat].name);
  const namesFor = (seats, me) => nameList.format(seats.map((seat) => nameFor(seat, me)));

  function explainBid(seat, bid, raises, me) {
    if (seat === me) return "";
    const name = nameFor(seat, me);
    const partner = bid.seats && bid.seats.find((s) => s !== seat);
    const withPartner = partner === undefined ? "" : partner === me ? "vous" : players[partner].name;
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

  function explainTrou({ seats: [holder, partner], options }, me) {
    const who = holder === me ? "Vous avez" : `${players[holder].name} a`;
    if (options.length === 1) {
      return `${who} les quatre as : trou ♥ avec ${partner === me ? "vous" : players[partner].name}, 8 plis à faire.`;
    }
    return partner === me
      ? `Trou ! ${who} trois as et vous avez le quatrième : choisissez l'atout.`
      : `Trou ! ${who} trois as. ${players[partner].name} a le quatrième et choisit l'atout.`;
  }

  // --- Annonces -------------------------------------------------------------

  function startHand() {
    const hands = Whist.deal().map((hand) => hand.sort((a, b) =>
      Whist.SUITS.indexOf(a.suit) - Whist.SUITS.indexOf(b.suit) || b.rank - a.rank));
    handCount++;
    state = {
      phase: "donne",
      hands,
      auction: Whist.createAuction(hands, dealer),
      log: [], // { round, seat, bid } : toutes les annonces de la manche
      contract: null,
      turn: null,
      trick: [],
      lastTrick: null, // pli précédent, consultable
      seen: [],
      tricks: [0, 0, 0, 0],
      winners: [], // gagnant de chaque pli, dans l'ordre
      discards: [null, null, null, null], // petite misère
      scores: null, // { result, points } en fin de manche
      status: () => "Distribution des cartes…",
    };
    onChange();
    later(startBidding, dealTime);
  }

  function startBidding() {
    const { auction, log } = state;
    const { trou } = auction;
    state.phase = "annonces";
    state.status = () => "";
    if (!trou) {
      nextBid();
      return;
    }
    state.status = (me) => explainTrou(trou, me);
    log.push({ round: 0, seat: trou.seats[0], bid: { type: "trou-annonce" } });
    if (auction.high) log.push({ round: 0, seat: trou.seats[1], bid: auction.high });
    if (auction.choosingTrou && !players[auction.turn].robot) {
      nextBid();
    } else {
      onChange();
      later(nextBid, READ_DELAY);
    }
  }

  function nextBid() {
    const { auction } = state;
    state.turn = auction.turn;
    if (auction.turn === null) {
      if (auction.high) endBidding(auction.high);
      else finish(() => "Tout le monde passe : on redistribue.");
      return;
    }
    onChange();
    if (players[state.turn].robot) later(robotBid, THINK_DELAY);
  }

  function robotBid() {
    makeBid(Whist.chooseBid(state.auction));
    state.turn = null;
    onChange();
    later(nextBid, READ_DELAY);
  }

  function makeBid(bid) {
    const { auction, log } = state;
    const seat = auction.turn;
    const raises = Boolean(auction.teams[seat]); // son emballage a été dépassé
    let round = 0;
    if (!auction.choosingTrou) {
      // Nouveau tour dès qu'on repasse par le premier joueur à parler.
      const order = (s) => (s - auction.first + 4) % 4;
      const last = log.filter((entry) => entry.round > 0).pop();
      round = !last ? 1 : order(seat) > order(last.seat) ? last.round : last.round + 1;
    }
    log.push({ round, seat, bid });
    Whist.applyBid(auction, bid);
    state.status = (me) => explainBid(seat, bid, raises, me);
  }

  // Pause en fin d'annonces : la partie démarre quand le chef est prêt.
  function endBidding(contract) {
    state.contract = contract;
    state.phase = "bilan";
    const leader = Whist.firstLeader(contract, dealer);
    state.status = (me) => `Annonces terminées. ${namesFor(contract.seats, me)} : ${bidText(contract)}. `
      + (leader === me ? "Vous entamez." : `${players[leader].name} entame.`);
    onChange();
  }

  // --- Jeu de la carte ------------------------------------------------------

  function startPlay() {
    state.turn = Whist.firstLeader(state.contract, dealer);
    if (state.contract.type !== "petite-misere") {
      state.phase = "jeu";
      nextTurn();
      return;
    }
    state.phase = "ecart";
    state.status = (me) => (state.discards[me]
      ? "Les autres joueurs choisissent leur carte à écarter…"
      : "Petite misère : choisissez une carte à écarter.");
    for (const seat of SEATS) if (players[seat].robot) robotDiscard(seat);
    onChange();
  }

  const robotDiscard = (seat) =>
    discard(seat, Whist.chooseDiscard(state.hands[seat], state.contract, seat));

  function discard(seat, card) {
    state.discards[seat] = card;
    state.hands[seat] = state.hands[seat].filter((c) => c !== card);
  }

  function endDiscards() {
    if (state.discards.some((card) => !card)) {
      onChange();
      return;
    }
    state.phase = "jeu";
    nextTurn();
  }

  function nextTurn() {
    const { turn } = state;
    state.status = (me) => (turn === me ? "À vous de jouer." : `${players[turn].name} joue…`);
    onChange();
    if (players[turn].robot) later(robotPlay, BOT_DELAY);
  }

  function robotPlay() {
    const { turn: seat, hands, trick, contract, tricks, seen } = state;
    play(seat, Whist.chooseCard({ hand: hands[seat], trick, contract, seat, tricks, seen }));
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
    state.status = (me) => (winner === me ? "Vous remportez le pli." : `${players[winner].name} remporte le pli.`);
    onChange();
    later(() => {
      state.lastTrick = state.trick;
      state.trick = [];
      if (state.hands[CHIEF].length === 0 || Whist.isLost(state.contract, state.tricks)) endHand();
      else nextTurn();
    }, TRICK_DELAY);
  }

  function endHand() {
    const { contract } = state;
    const { results, points: change } = Whist.score(contract, state.tricks);
    points = points.map((total, seat) => total + change[seat]);
    const result = (me) => `${bidText(contract)}. ${results.map(({ seats, made, won }) =>
      `${namesFor(seats, me)} : contrat ${made ? "réussi" : "raté"} avec ${won} pli${won > 1 ? "s" : ""}.`).join(" ")}`;
    state.scores = { result, points: change };
    finish(result);
  }

  function finish(status) {
    state.phase = "fin";
    state.turn = null;
    state.status = status;
    onChange();
  }

  // --- Actions des joueurs --------------------------------------------------

  // Vrai si l'on attend une annonce ou une carte de ce joueur.
  const isWaitingFor = (seat) => state.turn === seat
    && (state.phase === "annonces" || (state.phase === "jeu" && state.trick.length < 4));

  function allowedCards(seat) {
    if (state.phase === "ecart") return state.discards[seat] ? [] : state.hands[seat];
    if (state.phase === "jeu" && isWaitingFor(seat)) return Whist.legalCards(state.hands[seat], state.trick);
    return [];
  }

  // Une action impossible (double clic, message en retard) est ignorée.
  function act(seat, action) {
    if (!state || !action || players[seat].robot) return;
    if (action.type === "bid" && state.phase === "annonces" && isWaitingFor(seat)) {
      const bid = Whist.bidOptions(state.auction).find((option) => bidKey(option) === action.key);
      if (!bid) return;
      makeBid(bid);
      nextBid();
    } else if (action.type === "card") {
      const card = allowedCards(seat).find((c) => cardKey(c) === action.key);
      if (!card) return;
      if (state.phase === "ecart") {
        discard(seat, card);
        endDiscards();
      } else {
        play(seat, card);
      }
    } else if (action.type === "continue" && seat === CHIEF) {
      if (state.phase === "bilan") {
        startPlay();
      } else if (state.phase === "fin") {
        // Si tout le monde a passé, le même donneur redistribue.
        if (state.scores) dealer = Whist.nextSeat(dealer);
        startHand();
      }
    }
  }

  // Un robot remplace un joueur parti, ou lui rend sa place.
  function setRobot(seat, robot) {
    if (players[seat].robot === robot) return;
    players[seat].robot = robot;
    if (isWaitingFor(seat)) {
      if (robot) later(state.phase === "jeu" ? robotPlay : robotBid, THINK_DELAY);
      else clearTimeout(timer);
    }
    if (robot && state.phase === "ecart" && !state.discards[seat]) {
      robotDiscard(seat);
      endDiscards();
    } else {
      onChange();
    }
  }

  // --- Vue d'un joueur ------------------------------------------------------

  // Tout est tourné pour que ce joueur soit à la place 0, en bas de son écran.
  // Seules sa main et les mains étalées y figurent.
  function viewFor(me) {
    const turned = (seat) => (seat === null ? null : (seat - me + 4) % 4);
    const rotate = (list) => SEATS.map((i) => list[(i + me) % 4]);
    const turnBid = (bid) => (bid && bid.seats ? { ...bid, seats: bid.seats.map(turned) } : bid);
    const turnTrick = (trick) => trick && trick.map(({ seat, card }) => ({ seat: turned(seat), card }));
    const { phase, auction, contract, log, trick, lastTrick, tricks, winners, scores, turn } = state;
    const isHidden = phase === "donne"; // rien n'est révélé pendant la distribution
    const isChief = me === CHIEF;

    let status = state.status(me);
    if (phase === "annonces" && turn === me && !auction.choosingTrou) status += " À vous de parler.";
    if (!isChief && phase === "bilan") status += ` ${players[CHIEF].name} va lancer le jeu.`;
    if (!isChief && phase === "fin" && !scores) status += ` ${players[CHIEF].name} va redistribuer.`;

    // Grande misère étalée : les mains des demandeurs sont visibles après le premier pli.
    const exposed = contract && contract.type === "misere-etalee" && winners.length > 0
      ? contract.seats.filter((seat) => seat !== me).map((seat) => ({ seat: turned(seat), cards: state.hands[seat] }))
      : [];
    return {
      handId: handCount,
      phase,
      isChief,
      players: rotate(players.map(({ name, robot }, seat) => ({ name, robot, look: seat }))),
      dealer: turned(dealer),
      turn: turned(turn),
      status: status.trim(),
      hand: state.hands[me],
      allowed: allowedCards(me).map(cardKey),
      options: phase === "annonces" && turn === me
        ? Whist.bidOptions(auction).map((bid) => ({ key: bidKey(bid), ...turnBid(bid) }))
        : [],
      auction: isHidden
        ? { high: null, last: [] }
        : { high: turnBid(auction.high), last: rotate(auction.last).map(turnBid) },
      contract: turnBid(contract),
      log: log.map(({ round, seat, bid }) => ({ round, seat: turned(seat), bid: turnBid(bid) })),
      trick: turnTrick(trick),
      lastTrick: turnTrick(lastTrick),
      tricks: rotate(tricks),
      winners: winners.map(turned),
      exposed,
      scores: scores && {
        result: scores.result(me),
        points: rotate(scores.points),
        totals: rotate(points),
      },
    };
  }

  return { start: startHand, act, setRobot, viewFor, stop: () => clearTimeout(timer) };
}
