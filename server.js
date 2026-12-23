const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3000);
const app = express();
const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: { origin: process.env.ALLOWED_ORIGIN ? process.env.ALLOWED_ORIGIN.split(",") : "*" },
  transports: ["websocket", "polling"]
});

const path = require("path");

app.use(express.static(__dirname));

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "futbol_arena_3d_v5(1).html"));
});
  
  
  
  

app.get("/health", (_req, res) => res.json({ ok: true, uptime: process.uptime() }));

const rooms = new Map();
const waiting = [];
const FIELD = { minX: -39, maxX: 39, minZ: -24, maxZ: 24 };

function cleanName(value) {
  return String(value || "Oyunçu").replace(/[<>]/g, "").trim().slice(0, 18) || "Oyunçu";
}
function makeRoomId() { return crypto.randomBytes(3).toString("hex").toUpperCase(); }
function makePlayer(socket, team, name) {
  return {
    id: socket.id, name: cleanName(name), team,
    x: team === "blue" ? -8 : 8, z: 0,
    input: { x: 0, z: 0, sprint: false },
    connected: true
  };
}
function publicState(room) {
  return {
    roomId: room.id,
    status: room.status,
    score: room.score,
    timeLeft: room.timeLeft,
    ball: room.ball,
    players: Object.values(room.players).map(p => ({
      id: p.id, name: p.name, team: p.team, x: p.x, z: p.z, connected: p.connected
    }))
  };
}
function joinRoom(socket, room, team, name) {
  const player = makePlayer(socket, team, name);
  room.players[socket.id] = player;
  socket.join(room.id);
  socket.data.roomId = room.id;
  socket.emit("match:joined", { roomId: room.id, playerId: socket.id, team, state: publicState(room) });
  io.to(room.id).emit("match:state", publicState(room));
}
function createRoom(socket, name) {
  const id = makeRoomId();
  const room = {
    id, status: "waiting", createdAt: Date.now(),
    players: {}, score: { blue: 0, red: 0 }, timeLeft: 180,
    ball: { x: 0, z: 0, vx: 0, vz: 0, owner: null },
    lastTick: Date.now()
  };
  rooms.set(id, room);
  joinRoom(socket, room, "blue", name);
  socket.emit("room:created", { roomId: id });
}
function joinByCode(socket, code, name) {
  const room = rooms.get(String(code || "").trim().toUpperCase());
  if (!room) return socket.emit("match:error", { message: "Bu otaq tapılmadı." });
  if (Object.keys(room.players).length >= 2) return socket.emit("match:error", { message: "Otaq artıq doludur." });
  if (room.status !== "waiting") return socket.emit("match:error", { message: "Matç artıq başlayıb." });
  joinRoom(socket, room, "red", name);
  room.status = "playing";
  io.to(room.id).emit("match:started", publicState(room));
}
function quickMatch(socket, name) {
  let room = null;
  while (waiting.length && !room) {
    const id = waiting.shift();
    const candidate = rooms.get(id);
    if (candidate && candidate.status === "waiting" && Object.keys(candidate.players).length === 1) room = candidate;
  }
  if (room) {
    joinRoom(socket, room, "red", name);
    room.status = "playing";
    io.to(room.id).emit("match:started", publicState(room));
  } else {
    createRoom(socket, name);
    const id = socket.data.roomId;
    waiting.push(id);
    socket.emit("match:waiting", { roomId: id, message: "Rəqib axtarılır..." });
  }
}
function leaveRoom(socket, notify = true) {
  const id = socket.data.roomId;
  if (!id) return;
  const room = rooms.get(id);
  socket.data.roomId = null;
  if (!room) return;
  delete room.players[socket.id];
  socket.leave(id);
  if (notify) io.to(id).emit("match:opponent-left", { message: "Rəqib oyundan ayrıldı." });
  if (Object.keys(room.players).length === 0) rooms.delete(id);
  else room.status = "waiting";
}
io.on("connection", socket => {
  socket.emit("server:ready", { version: "1.0.0" });

  socket.on("match:quick", data => {
    leaveRoom(socket, false);
    quickMatch(socket, data && data.name);
  });
  socket.on("room:create", data => {
    leaveRoom(socket, false);
    createRoom(socket, data && data.name);
  });
  socket.on("room:join", data => {
    leaveRoom(socket, false);
    joinByCode(socket, data && data.roomId, data && data.name);
  });
  socket.on("player:input", data => {
    const room = rooms.get(socket.data.roomId);
    if (!room || room.status !== "playing") return;
    const p = room.players[socket.id];
    if (!p) return;
    const x = Math.max(-1, Math.min(1, Number(data && data.x) || 0));
    const z = Math.max(-1, Math.min(1, Number(data && data.z) || 0));
    p.input = { x, z, sprint: !!(data && data.sprint) };
  });
  socket.on("match:leave", () => leaveRoom(socket));
  socket.on("disconnect", () => leaveRoom(socket));
});

const TICK = 50;
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.status !== "playing") continue;
    const dt = Math.min((now - room.lastTick) / 1000, 0.1);
    room.lastTick = now;
    for (const p of Object.values(room.players)) {
      const length = Math.hypot(p.input.x, p.input.z) || 1;
      const speed = p.input.sprint ? 8 : 5.8;
      p.x = Math.max(FIELD.minX, Math.min(FIELD.maxX, p.x + p.input.x / length * speed * dt));
      p.z = Math.max(FIELD.minZ, Math.min(FIELD.maxZ, p.z + p.input.z / length * speed * dt));
    }
    room.timeLeft = Math.max(0, room.timeLeft - dt);
    io.to(room.id).emit("match:state", publicState(room));
    if (room.timeLeft <= 0) {
      room.status = "finished";
      io.to(room.id).emit("match:finished", publicState(room));
    }
  }
}, TICK);

httpServer.listen(PORT, () => {
  console.log(`Futbol Arena server listening on port ${PORT}`);
});
