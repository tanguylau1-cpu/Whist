// Règles du whist belge (whist à la couleur) et décisions des robots.
// Aucun lien avec l'affichage.
// Places, dans le sens horaire : 0 = vous, 1 = Ouest, 2 = Nord, 3 = Est.
const Whist = (() => {
  const SEATS = [0, 1, 2, 3];
  const SUITS = ["♠", "♥", "♣", "♦"]; // ordre d'affichage
  const SUIT_ORDER = "♠♣♦♥"; // de la plus faible à la plus forte

  // Contrats du plus faible au plus fort : [type, plis à faire].
  const LADDER = [
    ["emballage", 8], ["solo", 5], ["emballage", 9], ["solo", 6], ["emballage", 10], ["solo", 7],
    ["emballage", 11], ["petite-misere", 0], ["emballage", 12], ["solo", 8], ["piccolo", 1],
    ["emballage", 13], ["abondance", 9], ["trou", 8], ["trou", 9],
    ["grande-misere", 0], ["abondance", 10],
    ["abondance", 11], ["misere-etalee", 0], ["chelem", 13],
  ];
  const NO_TRUMP = ["petite-misere", "piccolo", "grande-misere", "misere-etalee"];

  const nextSeat = (seat) => (seat + 1) % 4;
  const isNoTrump = (contract) => NO_TRUMP.includes(contract.type);

  // --- Distribution -------------------------------------------------------

  function createDeck() {
    // 11 = Valet, 12 = Dame, 13 = Roi, 14 = As
    return SUITS.flatMap((suit) => Array.from({ length: 13 }, (_, i) => ({ suit, rank: i + 2 })));
  }

  function shuffle(deck) {
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  // Treize cartes au hasard pour chacun.
  function deal() {
    const deck = shuffle(createDeck());
    return SEATS.map((seat) => deck.slice(seat * 13, (seat + 1) * 13));
  }

  // --- Annonces -----------------------------------------------------------

  function strength(contract) {
    if (!contract) return -1;
    const step = LADDER.findIndex(([type, level]) => type === contract.type && level === contract.level);
    return step * 4 + (contract.suit ? SUIT_ORDER.indexOf(contract.suit) : 0);
  }

  // Le plus petit contrat de ce type qui dépasse l'annonce la plus forte.
  function minimalContract(type, suit, seats, high) {
    return LADDER.filter(([t]) => t === type)
      .map(([, level]) => ({ type, suit, seats, level }))
      .find((contract) => strength(contract) > strength(high)) || null;
  }

  // Trois as ou plus : le trou est obligatoire.
  // Renvoie les deux partenaires et les contrats possibles.
  function findTrou(hands) {
    const seat = hands.findIndex((hand) => hand.filter((c) => c.rank === 14).length >= 3);
    if (seat < 0) return null;
    const holder = (suit, rank) =>
      hands.findIndex((hand) => hand.some((c) => c.suit === suit && c.rank === rank));
    const missing = SUITS.find((suit) => holder(suit, 14) !== seat);
    if (missing) {
      // Le détenteur du quatrième as choisit : 8 plis dans la couleur de son as, 9 dans une autre.
      const seats = [seat, holder(missing, 14)];
      return {
        seats,
        options: SUITS.map((suit) => ({ type: "trou", level: suit === missing ? 8 : 9, suit, seats }))
          .sort((a, b) => a.level - b.level),
      };
    }
    // Quatre as : atout cœur, avec le détenteur du plus haut cœur restant.
    let rank = 13;
    while (holder("♥", rank) === seat) rank--;
    const seats = [seat, holder("♥", rank)];
    return { seats, options: [{ type: "trou", level: 8, suit: "♥", seats }] };
  }

  function createAuction(hands, dealer) {
    const auction = {
      hands,
      dealer,
      first: nextSeat(dealer),
      turn: dealer,
      high: null,
      trou: findTrou(hands),
      choosingTrou: false,
      passed: [false, false, false, false],
      waited: [false, false, false, false],
      spoken: [false, false, false, false],
      abondance: [false, false, false, false],
      proposals: [null, null, null, null],
      teams: [null, null, null, null], // { suit, seats } après un emballage
      last: [null, null, null, null],
    };
    if (auction.trou) {
      const [holder, partner] = auction.trou.seats;
      auction.last[holder] = { type: "trou-annonce" };
      auction.choosingTrou = true;
      auction.turn = partner;
      // Avec quatre as, il n'y a rien à choisir.
      if (auction.trou.options.length === 1) applyBid(auction, auction.trou.options[0]);
    } else {
      advance(auction);
    }
    return auction;
  }

  // Passe au prochain joueur qui a encore à parler ; turn = null si c'est fini.
  function advance(auction) {
    let seat = auction.turn;
    for (let i = 0; i < 4; i++) {
      seat = nextSeat(seat);
      if (!auction.passed[seat] && !(auction.high && auction.high.seats.includes(seat))) {
        auction.turn = seat;
        return;
      }
    }
    auction.turn = null;
  }

  function bidOptions(auction) {
    if (auction.choosingTrou) return auction.trou.options;
    const { turn: seat, high, proposals, passed, teams } = auction;
    const hand = auction.hands[seat];
    const options = [{ type: "passe" }];
    const add = (type, suit, seats) => {
      const contract = minimalContract(type, suit, seats, high);
      if (contract) options.push(contract);
    };

    if (teams[seat]) {
      add("emballage", teams[seat].suit, teams[seat].seats);
      return options;
    }
    const holds = (suit) => hand.some((c) => c.suit === suit);
    for (const other of SEATS.filter((s) => s !== seat && !passed[s])) {
      if (proposals[other] && holds(proposals[other])) add("emballage", proposals[other], [other, seat]);
    }
    if (auction.waited[seat]) return options;

    const firstTurn = !auction.spoken[seat];
    if (firstTurn) {
      if (seat === auction.first && !high) options.push({ type: "attendre" });
      for (const suit of SUITS) {
        // Inutile de proposer une couleur qui ne pourrait plus dépasser l'annonce en cours.
        const useful = minimalContract("emballage", suit, [seat], high);
        if (holds(suit) && !proposals.includes(suit) && useful) options.push({ type: "proposition", suit });
      }
    }
    // Premier tour : abondance ou chelem. Le solo n'est possible qu'ensuite.
    // Qui a déjà annoncé une abondance peut encore surenchérir.
    const alone = firstTurn ? ["abondance", "chelem"]
      : auction.abondance[seat] ? ["solo", "abondance", "chelem"] : ["solo"];
    for (const type of alone) {
      for (const suit of SUITS) if (holds(suit)) add(type, suit, [seat]);
    }
    for (const type of NO_TRUMP) {
      // Plusieurs joueurs peuvent annoncer la même misère, chacun pour soi.
      if (high && high.type === type) options.push({ ...high, seats: [...high.seats, seat] });
      else add(type, null, [seat]);
    }
    return options;
  }

  function applyBid(auction, bid) {
    const seat = auction.turn;
    auction.last[seat] = bid;
    if (auction.choosingTrou) {
      // L'atout du trou est fixé : le tour d'annonces normal commence.
      auction.choosingTrou = false;
      auction.high = bid;
      auction.turn = auction.dealer;
      advance(auction);
      return;
    }
    auction.spoken[seat] = true;
    if (bid.type === "proposition") {
      auction.proposals[seat] = bid.suit;
    } else if (bid.type === "attendre") {
      auction.waited[seat] = true;
    } else {
      auction.proposals[seat] = null;
      if (bid.type === "passe") {
        auction.passed[seat] = true;
      } else {
        auction.high = bid;
        if (bid.type === "abondance") auction.abondance[seat] = true;
        if (bid.type === "emballage") {
          for (const member of bid.seats) {
            auction.teams[member] = { suit: bid.suit, seats: bid.seats };
            auction.proposals[member] = null;
          }
        }
      }
    }
    advance(auction);
  }

  // --- Jeu de la carte ----------------------------------------------------

  function firstLeader(contract, dealer) {
    if (contract.type === "abondance" || contract.type === "chelem") return contract.seats[0];
    if (contract.type === "trou") return contract.seats[1];
    return nextSeat(dealer);
  }

  // Un pli est une liste de { seat, card } dans l'ordre de jeu.
  function legalCards(hand, trick) {
    if (trick.length === 0) return hand;
    const following = hand.filter((c) => c.suit === trick[0].card.suit);
    return following.length > 0 ? following : hand;
  }

  function beats(card, best, trump) {
    if (card.suit === best.suit) return card.rank > best.rank;
    return card.suit === trump;
  }

  function winningPlay(trick, trump) {
    return trick.reduce((best, play) => (beats(play.card, best.card, trump) ? play : best));
  }

  const attackTricks = (contract, tricks) =>
    contract.seats.reduce((sum, seat) => sum + tricks[seat], 0);

  // Une misère se joue chacun pour soi : on suit les plis de chaque demandeur.
  const misereFailed = (contract, seat, tricks) => tricks[seat] > contract.level;

  // Pour chaque pli joué (liste des gagnants), vrai s'il est en faveur du contrat.
  function favourableTricks(contract, seat, winners) {
    if (!isNoTrump(contract)) return winners.map((winner) => contract.seats.includes(winner));
    let won = 0;
    return winners.map((winner, i) => {
      if (winner === seat) return ++won <= contract.level;
      // Piccolo : au 13e pli, il est trop tard pour prendre le sien.
      return i < 12 || won >= contract.level;
    });
  }

  // Vrai si le contrat est déjà perdu : la manche s'arrête.
  // À plusieurs misères, on continue tant qu'un demandeur peut réussir.
  function isLost(contract, tricks) {
    if (isNoTrump(contract)) return contract.seats.every((s) => misereFailed(contract, s, tricks));
    if (contract.type !== "abondance" && contract.type !== "chelem") return false;
    const played = tricks.reduce((a, b) => a + b, 0);
    return played - attackTricks(contract, tricks) > 13 - contract.level;
  }

  // --- Points -------------------------------------------------------------

  const FIXED_POINTS = {
    "petite-misere": 6, piccolo: 8, "grande-misere": 12, "misere-etalee": 24, chelem: 60,
  };
  const ABONDANCE_POINTS = { 9: 10, 10: 15, 11: 20 };
  const SOLO_POINTS = { 5: 3, 6: 4, 7: 5, 8: 7 };

  // Renvoie les points de chacun et un résultat par camp demandeur.
  function score(contract, tricks) {
    const { type, level, seats } = contract;
    if (isNoTrump(contract)) {
      const results = seats.map((seat) => ({ seats: [seat], won: tricks[seat], made: tricks[seat] === level }));
      return { results, points: settle(results.map((r) => ({ ...r, value: FIXED_POINTS[type] }))) };
    }
    const won = attackTricks(contract, tricks);
    const made = won >= level;
    const missing = Math.max(0, level - won);
    let value;
    if (type === "emballage") {
      const base = (n) => (n === 13 ? 30 : 8 + 3 * (n - 8));
      value = made ? base(won) : base(level) + 3 * missing;
    } else if (type === "solo") {
      value = SOLO_POINTS[level] + (made ? Math.min(won, 8) - level : missing);
    } else if (type === "trou") {
      value = won === 13 ? 30 : 16;
    } else if (type === "abondance") {
      value = ABONDANCE_POINTS[level];
    } else {
      value = FIXED_POINTS[type];
    }
    return { results: [{ seats, won, made }], points: settle([{ seats, made, value }]) };
  }

  // Seul, on gagne ou on perd contre chacun des trois autres joueurs.
  function settle(results) {
    const points = [0, 0, 0, 0];
    for (const { seats, made, value } of results) {
      const amount = made ? value : -value;
      const share = seats.length === 1 ? 3 : 1;
      for (const seat of SEATS) points[seat] += seats.includes(seat) ? amount * share : -amount;
    }
    return points;
  }

  // --- Robots : annonces --------------------------------------------------

  // Nombre de plis espérés avec cette couleur d'atout.
  function estimateTricks(hand, trump) {
    let total = 0;
    for (const suit of SUITS) {
      const cards = hand.filter((c) => c.suit === suit);
      const has = (rank) => cards.some((c) => c.rank === rank);
      if (suit === trump) {
        let honours = (has(14) ? 1 : 0) + (has(13) ? 0.9 : 0) + (has(12) ? 0.6 : 0) + (has(11) ? 0.3 : 0);
        total += Math.min(cards.length, honours + Math.max(0, cards.length - 3) * 0.9);
      } else {
        if (has(14)) total += 0.95;
        if (has(13)) total += has(14) ? 0.85 : cards.length > 1 ? 0.55 : 0.2;
        if (has(12) && cards.length > 2) total += has(14) || has(13) ? 0.4 : 0.15;
      }
    }
    return total;
  }

  // Risque de prendre un pli, carte par carte : 0 = main très basse.
  function cardDangers(hand) {
    return SUITS.flatMap((suit) =>
      hand.filter((c) => c.suit === suit)
        .sort((a, b) => a.rank - b.rank)
        .map((card, i) => ({ card, danger: Math.max(0, card.rank - (4 + 3 * i)) })))
      .sort((a, b) => b.danger - a.danger || b.card.rank - a.card.rank);
  }

  function chooseBid(auction) {
    const seat = auction.turn;
    const hand = auction.hands[seat];
    const options = bidOptions(auction);
    const tricks = Object.fromEntries(SUITS.map((suit) => [suit, estimateTricks(hand, suit)]));
    const length = (suit) => hand.filter((c) => c.suit === suit).length;
    if (auction.choosingTrou) {
      // Changer de couleur coûte un pli : il faut une couleur nettement meilleure.
      const gain = (b) => tricks[b.suit] - (b.level - 8) * 1.3;
      return options.reduce((best, b) => (gain(b) > gain(best) ? b : best));
    }
    const dangers = cardDangers(hand).map((d) => d.danger);
    const danger = dangers.reduce((a, b) => a + b, 0);
    const PARTNER_TRICKS = 5.2;

    const accepts = {
      chelem: (b) => tricks[b.suit] >= 12.3,
      abondance: (b) => tricks[b.suit] >= b.level - 0.4,
      "misere-etalee": () => danger === 0 && hand.every((c) => c.rank < 10),
      "grande-misere": () => danger === 0,
      emballage: (b) => (auction.teams[seat] || length(b.suit) >= 3)
        && tricks[b.suit] + PARTNER_TRICKS >= b.level,
      solo: (b) => length(b.suit) >= 5 && tricks[b.suit] >= b.level - 0.7,
      piccolo: () => hand.filter((c) => c.rank === 14).length === 1 && danger === dangers[0],
      "petite-misere": () => danger === dangers[0] && dangers[0] <= 6,
      proposition: (b) => length(b.suit) >= 5 && tricks[b.suit] >= 3
        && tricks[b.suit] + PARTNER_TRICKS >= minimalContract("emballage", b.suit, [seat], auction.high).level,
    };
    for (const type of Object.keys(accepts)) {
      const candidates = options.filter((b) => b.type === type && accepts[type](b));
      if (candidates.length > 0) {
        return candidates.reduce((best, b) => (tricks[b.suit] > tricks[best.suit] ? b : best));
      }
    }
    return options[0];
  }

  // Petite misère : chaque joueur écarte une carte.
  function chooseDiscard(hand, contract, seat) {
    if (contract.seats.includes(seat)) return cardDangers(hand)[0].card;
    return hand.reduce((best, c) => (c.rank > best.rank ? c : best));
  }

  // --- Robots : jeu de la carte -------------------------------------------

  // Le robot ne connaît que sa main, le contrat et les cartes déjà jouées (seen).
  function chooseCard({ hand, trick, contract, seat, tricks, seen }) {
    const legal = legalCards(hand, trick);
    return isNoTrump(contract)
      ? chooseMisereCard(legal, trick, contract, seat, tricks)
      : chooseTrickCard(hand, legal, trick, contract, seat, seen);
  }

  function chooseMisereCard(legal, trick, contract, seat, tricks) {
    const cards = [...legal].sort((a, b) => a.rank - b.rank);
    const lowest = cards[0];
    const highest = cards[cards.length - 1];
    // Un demandeur qui a échoué rejoint la défense.
    const inPlay = contract.seats.filter((s) => !misereFailed(contract, s, tricks));
    const declares = inPlay.includes(seat);
    const wantsTrick = declares && tricks[seat] < contract.level;
    if (trick.length === 0) return wantsTrick ? highest : lowest;

    const best = winningPlay(trick, null);
    const winners = cards.filter((c) => beats(c, best.card, null));
    const losers = cards.filter((c) => !winners.includes(c));
    const highestLoser = losers[losers.length - 1];

    if (declares) {
      if (wantsTrick && winners.length > 0) return highest;
      if (highestLoser) return highestLoser;
      return trick.length === 3 ? highest : lowest;
    }
    // En défense : rester sous un demandeur pour lui laisser le pli.
    if (!trick.some((p) => inPlay.includes(p.seat))) {
      return cards[0].suit === trick[0].card.suit ? lowest : highest;
    }
    if (inPlay.includes(best.seat)) return highestLoser || highest;
    return highest;
  }

  function chooseTrickCard(hand, legal, trick, contract, seat, seen) {
    const trump = contract.suit;
    const attacks = contract.seats.includes(seat);
    const sameSide = (other) => contract.seats.includes(other) === attacks;
    const cost = (c) => c.rank + (c.suit === trump ? 100 : 0);
    const cards = [...legal].sort((a, b) => cost(a) - cost(b));

    if (trick.length === 0) {
      // Une carte est maîtresse si aucune carte plus forte ne reste chez les autres.
      const isMaster = (c) => {
        const higher = [...seen, ...hand].filter((o) => o.suit === c.suit && o.rank > c.rank);
        return higher.length === 14 - c.rank;
      };
      const trumps = cards.filter((c) => c.suit === trump);
      const side = cards.filter((c) => c.suit !== trump);
      const trumpsOut = 13 - trumps.length - seen.filter((c) => c.suit === trump).length;
      // L'attaque fait d'abord tomber les atouts adverses.
      if (attacks && trumpsOut > 0 && trumps.length >= 3) {
        const top = trumps[trumps.length - 1];
        return isMaster(top) || trumps.length >= 5 ? top : trumps[0];
      }
      const master = side.find(isMaster);
      if (master) return master;
      if (side.length === 0) return trumps[trumps.length - 1];
      const length = (c) => side.filter((other) => other.suit === c.suit).length;
      return side.reduce((best, c) => (length(c) > length(best) ? c : best));
    }

    const best = winningPlay(trick, trump);
    const isLast = trick.length === 3;
    if (sameSide(best.seat) && (isLast || best.card.rank >= 13 || best.card.suit === trump)) return cards[0];

    const winners = cards.filter((c) => beats(c, best.card, trump));
    if (winners.length === 0) return cards[0];
    // En dernier, ou pour couper : la carte gagnante la moins chère.
    const follows = cards[0].suit === trick[0].card.suit;
    if (isLast || !follows) return winners[0];
    // En deuxième, on garde ses cartes sauf avec l'As ; en troisième, on monte.
    const strongest = winners[winners.length - 1];
    if (trick.length === 1 && strongest.rank !== 14) return cards[0];
    return strongest;
  }

  return {
    SUITS, nextSeat, deal, createAuction, bidOptions, applyBid, chooseBid, chooseDiscard,
    firstLeader, legalCards, winningPlay, isNoTrump, isLost, attackTricks, favourableTricks, score, chooseCard,
  };
})();
