const path = require("path");
const http = require("http");
const express = require("express");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const TARGET_SECONDS = 12.25;

app.use(express.static(path.join(__dirname, "public")));

app.get("/host", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "host.html"));
});

app.get("/play", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "play.html"));
});

let gameState = {
  status: "waiting", // "waiting" | "playing" | "finished"
  startTime: null,
  players: {} // socket.id -> { id, name, elapsed, diff, stoppedAt }
};

function getRankedPlayers() {
  return Object.values(gameState.players).sort((a, b) => {
    if (a.diff === null && b.diff === null) return 0;
    if (a.diff === null) return 1;
    if (b.diff === null) return -1;
    return a.diff - b.diff;
  });
}

function broadcastState() {
  io.emit("game:state", {
    status: gameState.status,
    startTime: gameState.startTime,
    targetSeconds: TARGET_SECONDS,
    players: getRankedPlayers()
  });
}

io.on("connection", (socket) => {
  console.log("[접속]", socket.id);

  socket.emit("game:state", {
    status: gameState.status,
    startTime: gameState.startTime,
    targetSeconds: TARGET_SECONDS,
    players: getRankedPlayers()
  });

  // 1) 참가자 등록
  socket.on("player:join", (rawName) => {
    const name = String(rawName || "").trim().slice(0, 20);
    if (!name) return;

    gameState.players[socket.id] = {
      id: socket.id,
      name,
      elapsed: null,
      diff: null,
      stoppedAt: null
    };

    console.log(`[참가 등록] ${name} (${socket.id})`);
    socket.emit("player:joined", { id: socket.id, name });
    broadcastState();
  });

  // 2) 사회자: 게임 시작
  socket.on("host:start", () => {
    gameState.status = "playing";
    gameState.startTime = Date.now();

    for (const id of Object.keys(gameState.players)) {
      gameState.players[id].elapsed = null;
      gameState.players[id].diff = null;
      gameState.players[id].stoppedAt = null;
    }

    console.log("[게임 시작] startTime =", gameState.startTime);
    broadcastState();
  });

  // 3) 참가자: STOP 클릭
  socket.on("player:stop", () => {
    const player = gameState.players[socket.id];
    if (!player) return;
    if (gameState.status !== "playing" || gameState.startTime === null) return;
    if (player.elapsed !== null) return;

    const now = Date.now();
    // 서버 기준 시작 시각(startTime)과 STOP 수신 시각(now)의 차이(ms)
    const rawMs = now - gameState.startTime;
    const elapsed = Number((rawMs / 1000).toFixed(3));
    const diff = Number(Math.abs(elapsed - TARGET_SECONDS).toFixed(3));

    player.elapsed = elapsed;
    player.diff = diff;
    player.stoppedAt = now;

    // 서버 콘솔(및 Render Logs)에서 startTime, now, 차이(rawMs)와 계산 결과 확인용 로그
    console.log(
      `[STOP 클릭] ${player.name}: startTime=${gameState.startTime}, now=${now}, 차이=${rawMs}ms (${elapsed}초, 오차=${diff}초)`
    );

    socket.emit("player:result", {
      name: player.name,
      elapsed,
      diff,
      target: TARGET_SECONDS
    });

    broadcastState();
  });

  // 4) 사회자: 결과 확정
  socket.on("host:finish", () => {
    gameState.status = "finished";
    console.log("[게임 종료]");
    broadcastState();
  });

  // 5) 사회자: 게임 재설정 (접속 유지, 기록/상태 초기화)
  socket.on("host:reset", () => {
    gameState.status = "waiting";
    gameState.startTime = null;

    for (const id of Object.keys(gameState.players)) {
      gameState.players[id].elapsed = null;
      gameState.players[id].diff = null;
      gameState.players[id].stoppedAt = null;
    }

    console.log("[게임 재설정] 상태=waiting, 기록 초기화");
    broadcastState();
  });

  socket.on("disconnect", () => {
    const player = gameState.players[socket.id];
    if (player) {
      console.log(`[접속 해제] ${player.name} (${socket.id})`);
      delete gameState.players[socket.id];
      broadcastState();
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Host page: http://localhost:${PORT}/host`);
  console.log(`Play page: http://localhost:${PORT}/play`);
});