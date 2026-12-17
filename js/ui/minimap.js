/*
 * Мінікарта й велика карта (canvas 2D).
 */
import {
  CHECKPOINT,
  DEPOTS,
  FORK_POINT,
  MUD_PATCHES,
  ROADS,
  UNLOAD_POINT,
} from "../game/map.js";
import { PatrolMode } from "../game/patrol.js";

function drawMap(canvas, trip, full = false) {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const van = trip.van;
  const walking = trip.walking;
  const player = walking ? trip.walk.hero : van.position;
  const { x: px, z: pz } = player;
  const scale = full
    ? Math.min(height / 719, width / Math.max(455, Math.abs(px) * 2 + 52))
    : walking
      ? width / 53
      : width / 238;
  const centerX = full ? 0 : px;
  const centerZ = full ? 0 : pz - (walking ? 1 : 12);
  const toScreenX = (x) => width / 2 + (x - centerX) * scale;
  const toScreenY = (z) => height / 2 + (z - centerZ) * scale;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#0f202bea";
  ctx.fillRect(0, 0, width, height);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "#90d7cc1b";
  ctx.beginPath();
  for (let line = -350; line <= 350; line += 25) {
    ctx.moveTo(toScreenX(line), 0);
    ctx.lineTo(toScreenX(line), height);
    ctx.moveTo(0, toScreenY(line));
    ctx.lineTo(width, toScreenY(line));
  }
  ctx.stroke();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let road of ROADS) {
    ctx.strokeStyle = road.id === "highway" ? "#d4d0bc" : "#b0906d";
    ctx.lineWidth = full ? 6 : road.id === "highway" ? 8 : 5;
    if (road.id === "bypass") {
      ctx.setLineDash([10, 8]);
    }
    ctx.beginPath();
    for (let [x, z] of road.points) {
      ctx.lineTo(toScreenX(x), toScreenY(z));
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (let [x, z, rx, rz] of MUD_PATCHES) {
    ctx.fillStyle = "#C08554bb";
    ctx.beginPath();
    ctx.ellipse(
      toScreenX(x),
      toScreenY(z),
      rx * scale,
      rz * scale,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  function marker(x, z, color, label = "", size = 7, square = false) {
    let sx = toScreenX(x);
    let sy = toScreenY(z);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#09131d";
    ctx.fillStyle = color;
    ctx.beginPath();
    if (square) {
      ctx.rect(sx - size, sy - size, size * 2, size * 2);
    } else {
      ctx.arc(sx, sy, size, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();
    if (label) {
      ctx.font = "bold " + (full ? 22 : 18) + "px Arial";
      ctx.textAlign = sx > width * 0.77 ? "right" : "left";
      const textX = sx + (sx > width * 0.77 ? -size - 7 : size + 7);
      ctx.strokeText(label, textX, sy + 6);
      ctx.fillText(label, textX, sy + 6);
    }
  }
  for (const depot of DEPOTS) {
    marker(
      depot.x,
      depot.z,
      depot === trip.depot ? "#ffcc79" : "#98acb6",
      full ? depot.short : "",
      7,
      true,
    );
  }
  marker(...FORK_POINT, "#efd087", full ? "Розвилка" : "", 6);
  marker(...CHECKPOINT, "#ff885e", "КПП", 8, true);
  marker(...UNLOAD_POINT, "#64f7c5", full ? "Розвантаження" : "Фініш", 9);
  for (const unit of trip.units) {
    if (
      unit.mode !== PatrolMode.STANDBY &&
      Math.hypot(px - unit.x, pz - unit.z) < 132
    ) {
      ctx.save();
      ctx.translate(toScreenX(unit.x), toScreenY(unit.z));
      ctx.rotate(-unit.yaw);
      ctx.fillStyle = "#ff5e4c4c";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 44 * scale, -Math.PI / 2 - 0.51, -Math.PI / 2 + 0.51);
      ctx.fill();
      ctx.restore();
      marker(unit.x, unit.z, "#ff544b", full ? "Патруль" : "", 9);
    }
  }
  if (walking) {
    marker(
      van.position.x,
      van.position.z,
      "#ffc774",
      full || trip.walk.distanceToVan > 6 ? "Бус" : "",
      9,
      true,
    );
  }
  ctx.save();
  ctx.translate(toScreenX(px), toScreenY(pz));
  ctx.rotate(walking ? -trip.walk.camera : -van.yaw);
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(13, 14);
  ctx.lineTo(0, 8);
  ctx.lineTo(-13, 14);
  ctx.closePath();
  ctx.fillStyle = "#78e5ff";
  ctx.strokeStyle = "#071724";
  ctx.lineWidth = 4;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.font = "bold 21px Arial";
  ctx.textAlign = "center";
  ctx.fillStyle = "#bbe9f4";
  ctx.fillText("Пн", width - 32, 32);
  if (!full) {
    const [tx, tz] = walking ? [van.position.x, van.position.z] : trip.goal;
    const dx = toScreenX(tx) - width / 2;
    const dy = toScreenY(tz) - height / 2;
    const overflow = Math.max(
      Math.abs(dx) / (width / 2 - 15),
      Math.abs(dy) / (height / 2 - 15),
    );
    if (overflow > 1) {
      ctx.fillStyle = walking
        ? "#ffcb72"
        : tz === CHECKPOINT[1]
          ? "#ff945f"
          : "#61eeba";
      ctx.beginPath();
      ctx.arc(
        width / 2 + dx / overflow,
        height / 2 + dy / overflow,
        7,
        0,
        2 * Math.PI,
      );
      ctx.fill();
    }
  }
}

export { drawMap };
