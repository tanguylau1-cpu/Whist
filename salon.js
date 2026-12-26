// Point de départ de la page de jeu, selon la fin de l'adresse :
//   jeu.html               partie seul contre trois robots
//   jeu.html#creer         nouveau salon, dont on est le chef
//   jeu.html#salon=ABC234  salon d'un autre joueur
let room = null;

function playAlone() {
  const names = ["Vous"];
  while (names.length < 4) names.push(randomRobotName(names));
  const game = createGame({
    players: names.map((name, seat) => ({ name, robot: seat !== USER })),
    onChange: () => showView(game.viewFor(USER)),
    dealTime: reducedMotion.matches ? 0 : undefined,
  });
  sendAction = (action) => game.act(USER, action);
  game.start();
}

// --- Écran du salon ---------------------------------------------------------

function showLobby(lobby) {
  const isChief = lobby.you === 0;
  document.body.classList.add("lobby");
  $("room-message").hidden = true;
  $("room-lobby").hidden = false;
  $("room-seats").replaceChildren(...lobby.seats.map((player, seat) => {
    const item = element("li", player ? "" : "free");
    const avatar = element("div", "avatar");
    if (player && player.robot) avatar.innerHTML = robotSvg(seat);
    else avatar.append(player ? personElement(player.name, seat) : element("span", "person", "?"));
    const role = !player ? "" : [
      seat === 0 && "chef", seat === lobby.you && "vous", player.robot && "robot",
    ].filter(Boolean).join(", ");
    item.append(avatar, element("span", "player-name", player ? player.name : "Place libre"), element("span", "role", role));
    if (isChief && seat > 0) {
      const button = element("button", "bid-button", player ? "Retirer" : "Ajouter un robot");
      button.type = "button";
      if (player) button.setAttribute("aria-label", `Retirer ${player.name}`);
      button.addEventListener("click", () => {
        if (player) room.remove(seat);
        else room.addRobot(seat);
        // La liste vient d'être redessinée : on garde le bouton de cette place actif.
        $("room-seats").children[seat].querySelector("button").focus();
      });
      item.append(button);
    }
    return item;
  }));
  const missing = lobby.seats.filter((player) => !player).length;
  const places = `Il manque ${missing} joueur${missing > 1 ? "s" : ""}`;
  $("room-start").hidden = !isChief;
  $("room-start").disabled = missing > 0;
  $("room-hint").textContent = isChief
    ? (missing ? `${places}. Partagez le code ou ajoutez des robots.` : "La table est complète.")
    : (missing ? `${places}.` : `${lobby.seats[0].name} va lancer la partie.`);
}

// Attente ou échec : remplace l'écran du salon, et la table si la partie a commencé.
function showMessage(text, isFinal) {
  document.body.classList.add("lobby");
  $("scores").close();
  $("room-lobby").hidden = true;
  $("room-message").hidden = false;
  $("room-text").textContent = text;
  $("room-back").hidden = !isFinal;
}

function showGame(view) {
  document.body.classList.remove("lobby");
  showView(view);
}

function showCode(code) {
  const link = new URL(`index.html#rejoindre=${code}`, location.href).href;
  $("room-code").textContent = code;
  $("room-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(link);
      $("room-copy").textContent = "Lien copié";
    } catch {
      window.prompt("Copiez ce lien pour inviter des joueurs :", link);
    }
    setTimeout(() => { $("room-copy").textContent = "Copier le lien"; }, 2000);
  });
}

function enterRoom() {
  const name = cleanName(localStorage.getItem("whist-nom") || "");
  const code = cleanCode((location.hash.match(/^#salon=(.*)$/) || [])[1] || "");
  if (!name) { // lien ouvert sans passer par le menu
    location.replace(code ? `index.html#rejoindre=${code}` : "index.html#creer");
    return;
  }
  const fail = (message) => showMessage(message, true);
  if (code) {
    showMessage("Connexion au salon…", false);
    showCode(code);
    room = joinRoom(code, name, { onLobby: showLobby, onView: showGame, onWait: showMessage, onFail: fail });
  } else {
    showMessage("Création du salon…", false);
    room = openRoom(name, { onCode: showCode, onLobby: showLobby, onView: showGame, onFail: fail });
    $("room-start").addEventListener("click", () => room.start());
  }
  sendAction = (action) => room.send(action);

  // Sans le chef, la partie s'arrête pour tout le monde.
  window.addEventListener("beforeunload", (event) => {
    if (room.hasGuests()) event.preventDefault();
  });
  window.addEventListener("pagehide", () => room.close());
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload(); // page restaurée, mais liaisons fermées
  });
}

window.addEventListener("hashchange", () => location.reload());
if (location.hash === "#creer" || location.hash.startsWith("#salon=")) enterRoom();
else playAlone();
