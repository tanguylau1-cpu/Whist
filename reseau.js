// Liaison directe entre les navigateurs d'un salon (WebRTC, via PeerJS).
// Le service public de PeerJS ne sert qu'à la mise en relation : le chef est le
// centre du salon, les invités ne parlent qu'à lui.
const PEER_PREFIX = "whist-belge-";
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sans O/0, I/1/L
const CODE_LENGTH = 6;
const NAME_LENGTH = 14;
const LINK_OPTIONS = { reliable: true, serialization: "json" };
const PING_DELAY = 4000;
const SILENCE_LIMIT = 16000; // sans nouvelles au-delà, la liaison est perdue
const OPEN_LIMIT = 15000; // pour établir une liaison
const RETRY_DELAY = 2500;
const MAX_RETRIES = 8;

const cleanCode = (text) => String(text).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, CODE_LENGTH);
const cleanName = (text) => String(text).replace(/\s+/g, " ").trim().slice(0, NAME_LENGTH).trim();

function randomCode() {
  const bytes = crypto.getRandomValues(new Uint32Array(CODE_LENGTH));
  return [...bytes].map((n) => CODE_LETTERS[n % CODE_LETTERS.length]).join("");
}

// Appelle onLost une seule fois si l'autre côté ne donne plus signe de vie.
function watchLink(link, onLost) {
  let heard = Date.now();
  const timer = setInterval(() => {
    if (Date.now() - heard > SILENCE_LIMIT) lost();
    else if (link.open) link.send({ type: "ping" });
  }, PING_DELAY);
  let isOver = false;
  function lost() {
    if (isOver) return;
    isOver = true;
    clearInterval(timer);
    link.close();
    onLost();
  }
  link.on("data", () => { heard = Date.now(); });
  link.on("close", lost);
  link.on("error", lost);
  return lost;
}

// --- Chef du salon ----------------------------------------------------------

// onCode(code), onLobby(salon), onView(vue), onFail(message)
function openRoom(name, { onCode, onLobby, onView, onFail }) {
  // Place 0 : le chef. Ailleurs : null, ou { name, robot, id, link }.
  const seats = [{ name, robot: false }, null, null, null];
  let game = null;
  let peer = null;
  let isReady = false;

  function open() {
    const code = randomCode();
    peer = new Peer(PEER_PREFIX + code);
    peer.on("open", () => {
      if (isReady) return;
      isReady = true;
      onCode(code);
      update();
    });
    peer.on("connection", welcome);
    // Le service de mise en relation a coupé : on y revient pour les prochains arrivants.
    peer.on("disconnected", () => setTimeout(() => {
      if (!peer.destroyed && peer.disconnected) peer.reconnect();
    }, RETRY_DELAY));
    peer.on("error", (error) => {
      if (isReady) return; // la partie continue sur les liaisons déjà établies
      peer.destroy();
      if (error.type === "unavailable-id") open();
      else onFail("Impossible de créer le salon. Vérifiez votre connexion à Internet, puis réessayez.");
    });
  }

  function welcome(link) {
    const lost = watchLink(link, () => leave(link));
    link.on("data", (message) => {
      if (!message || typeof message !== "object") return;
      const seat = seats.findIndex((player) => player && player.link === link);
      if (message.type === "join" && seat < 0) join(link, message);
      else if (message.type === "leave") lost();
      else if (message.type === "action" && seat > 0 && game) game.act(seat, message.action);
    });
  }

  function join(link, { id, name: wanted }) {
    if (typeof id !== "string" || !id) return;
    // Un joueur qui revient (page rechargée, réseau coupé) retrouve sa place.
    const known = seats.findIndex((player) => player && player.id === id);
    if (known > 0) {
      const old = seats[known].link;
      seats[known].link = link;
      if (old) old.close();
      if (game) game.setRobot(known, false);
      update();
      return;
    }
    const free = seats.indexOf(null);
    if (game || free < 0) {
      refuse(link, game ? "La partie a déjà commencé dans ce salon." : "Ce salon est complet.");
      return;
    }
    seats[free] = { name: uniqueName(cleanName(wanted || "") || "Joueur"), robot: false, id, link };
    update();
  }

  function refuse(link, reason) {
    link.send({ type: "refused", reason });
    setTimeout(() => link.close(), 1000); // le temps que le message parte
  }

  function uniqueName(wanted) {
    const isTaken = (text) => seats.some((player) => player && player.name === text);
    let result = wanted;
    for (let i = 2; isTaken(result); i++) result = `${wanted} ${i}`;
    return result;
  }

  function leave(link) {
    const seat = seats.findIndex((player) => player && player.link === link);
    if (seat < 0) return;
    if (game) {
      seats[seat].link = null;
      game.setRobot(seat, true);
    } else {
      seats[seat] = null;
      update();
    }
  }

  // Envoie à chacun l'état du salon, ou sa vue de la partie.
  function update() {
    seats.forEach((player, seat) => {
      if (!player || player.robot || (seat > 0 && !(player.link && player.link.open))) return;
      if (game) {
        const view = game.viewFor(seat);
        if (seat === 0) onView(view);
        else player.link.send({ type: "view", view });
        return;
      }
      const lobby = {
        you: seat,
        seats: seats.map((other) => other && { name: other.name, robot: other.robot }),
      };
      if (seat === 0) onLobby(lobby);
      else player.link.send({ type: "lobby", lobby });
    });
  }

  open();
  return {
    addRobot(seat) {
      if (game || seats[seat]) return;
      seats[seat] = { name: randomRobotName(seats.map((player) => player && player.name)), robot: true };
      update();
    },
    remove(seat) {
      if (game || seat === 0 || !seats[seat]) return;
      const { link } = seats[seat];
      seats[seat] = null;
      if (link) refuse(link, "Le chef du salon vous a retiré.");
      update();
    },
    start() {
      if (game || seats.includes(null)) return;
      // Les places gardent leur liaison : la partie a ses propres joueurs.
      const players = seats.map(({ name: player, robot }) => ({ name: player, robot }));
      game = createGame({ players, onChange: update });
      game.start();
    },
    send: (action) => game && game.act(0, action),
    hasGuests: () => seats.some((player) => player && player.link),
    close() {
      if (game) game.stop();
      for (const player of seats) {
        if (player && player.link && player.link.open) player.link.send({ type: "closed" });
      }
      peer.destroy();
    },
  };
}

// --- Invité -----------------------------------------------------------------

// onLobby(salon), onView(vue), onWait(message), onFail(message)
function joinRoom(code, name, { onLobby, onView, onWait, onFail }) {
  // Propre à l'onglet : permet de retrouver sa place après une coupure.
  const id = sessionStorage.getItem("whist-id") || randomCode() + randomCode();
  sessionStorage.setItem("whist-id", id);
  let peer = null;
  let link = null;
  let retries = 0;
  let hasJoined = false;
  let isOver = false;

  function fail(message) {
    if (isOver) return;
    isOver = true;
    if (peer) peer.destroy();
    onFail(message);
  }

  function connect() {
    if (isOver) return;
    if (peer) peer.destroy();
    const current = new Peer();
    peer = current;
    const isStale = () => isOver || peer !== current;
    let isDone = false; // cette tentative a déjà échoué ou été relancée
    const retry = (message) => {
      if (isStale() || isDone) return;
      isDone = true;
      clearTimeout(limit);
      if (!hasJoined || ++retries > MAX_RETRIES) {
        fail(message);
        return;
      }
      onWait("Liaison perdue avec le chef du salon. Reconnexion…");
      setTimeout(connect, RETRY_DELAY);
    };
    const limit = setTimeout(
      () => retry("La liaison avec le chef du salon n'a pas pu s'établir. Un des deux réseaux la bloque peut-être."),
      OPEN_LIMIT,
    );

    current.on("error", (error) => retry(error.type === "peer-unavailable"
      ? (hasJoined ? "Le salon a été fermé." : "Aucun salon ouvert avec ce code.")
      : "Impossible de rejoindre le salon. Vérifiez votre connexion à Internet, puis réessayez."));
    current.on("open", () => {
      if (isStale() || link && link.open && link.provider === current) return;
      link = current.connect(PEER_PREFIX + code, LINK_OPTIONS);
      const mine = link;
      mine.on("open", () => {
        clearTimeout(limit);
        mine.send({ type: "join", id, name });
      });
      watchLink(mine, () => retry("La liaison avec le chef du salon est perdue."));
      mine.on("data", (message) => {
        if (isStale() || !message) return;
        if (message.type === "lobby" || message.type === "view") {
          hasJoined = true;
          retries = 0;
          if (message.type === "lobby") onLobby(message.lobby);
          else onView(message.view);
        } else if (message.type === "refused") {
          fail(message.reason);
        } else if (message.type === "closed") {
          fail("Le chef a fermé le salon.");
        }
      });
    });
  }

  connect();
  return {
    send: (action) => link && link.open && link.send({ type: "action", action }),
    hasGuests: () => false,
    close() {
      isOver = true;
      if (link && link.open) link.send({ type: "leave" });
      if (peer) peer.destroy();
    },
  };
}
