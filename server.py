#!/usr/bin/env python3
"""
SpaceShipZ — Zero-Dependency Async HTTP + WebSocket Multiplayer Server
Serves static game files, relays real-time RFC 6455 WebSocket room state,
and simulates persistent AI bot pilots inside every active lobby.
Run: python server.py [port] [--lan]
"""

import asyncio
import base64
import hashlib
import json
import math
import mimetypes
import os
import random
import socket
import struct
import sys
import time
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

# Active rooms: room_id -> dict[client_id, dict]
ROOMS = {}
# Bot states per active room: room_id -> list[dict]
ROOM_BOTS = {}
# Custom rules per room: room_id -> dict
ROOM_RULES = {}
NEXT_ID = 1

DEFAULT_RULES = {
    "difficulty": "standard",  # "peaceful" | "standard" | "ace"
    "pvp": False,
    "bots": 3,
    "speedMult": 1.0,
    "public": True,
    "hostName": "",
}

BOT_PROFILES = [
    {"id": "bot-nova", "name": "BOT-NOVA", "color": 0x34D399, "orbitR": 165, "alt": 42, "speed": 0.16, "phase": 0.0, "ship": "striker"},
    {"id": "bot-viper", "name": "BOT-VIPER", "color": 0xFB7185, "orbitR": 215, "alt": -18, "speed": -0.13, "phase": 2.1, "ship": "phantom"},
    {"id": "bot-orion", "name": "BOT-ORION", "color": 0xFBBF24, "orbitR": 135, "alt": 85, "speed": 0.19, "phase": 4.2, "ship": "titan"},
    {"id": "bot-echo", "name": "BOT-ECHO", "color": 0x38BDF8, "orbitR": 250, "alt": 60, "speed": 0.14, "phase": 1.1, "ship": "interceptor"},
    {"id": "bot-lyra", "name": "BOT-LYRA", "color": 0xA78BFA, "orbitR": 190, "alt": -48, "speed": -0.17, "phase": 3.4, "ship": "phantom"},
    {"id": "bot-apex", "name": "BOT-APEX", "color": 0xF97316, "orbitR": 275, "alt": 12, "speed": 0.12, "phase": 5.3, "ship": "titan"},
]

VALID_SHIPS = {"interceptor", "striker", "titan", "phantom"}
VALID_DIFFS = {"peaceful", "standard", "ace"}
VALID_SPEEDS = (0.75, 1.0, 1.35, 1.75)


def sanitize_rules(raw, fallback=None):
    base = dict(fallback or DEFAULT_RULES)
    if not isinstance(raw, dict):
        return base
    diff = str(raw.get("difficulty", base["difficulty"])).lower()
    if diff in VALID_DIFFS:
        base["difficulty"] = diff
    if "pvp" in raw:
        base["pvp"] = bool(raw["pvp"])
    if "bots" in raw:
        try:
            base["bots"] = max(0, min(6, int(raw["bots"])))
        except Exception:
            pass
    if "speedMult" in raw:
        try:
            sm = float(raw["speedMult"])
            if math.isfinite(sm):
                base["speedMult"] = min(VALID_SPEEDS, key=lambda x: abs(x - sm))
        except Exception:
            pass
    if "public" in raw:
        base["public"] = bool(raw["public"])
    if "hostName" in raw:
        base["hostName"] = str(raw["hostName"]).strip()[:18]
    return base


def get_room_rules(room_id: str):
    if room_id not in ROOM_RULES:
        ROOM_RULES[room_id] = dict(DEFAULT_RULES)
    return ROOM_RULES[room_id]


def get_public_rooms_list():
    out = []
    for rid, room in list(ROOMS.items()):
        rules = get_room_rules(rid)
        if not rules.get("public", True):
            continue
        out.append({
            "room": rid,
            "humans": len(room),
            "bots": len(ROOM_BOTS.get(rid, [])),
            "rules": rules,
        })
    out.sort(key=lambda r: (-r["humans"], r["room"]))
    return out

BOT_CHAT_LINES = [
    "Scanning Aether Prime orbit.",
    "Clear skies ahead, pilot!",
    "Watch out for the asteroid belt.",
    "Checking out the rings!",
    "Heading down toward the colony.",
    "Nice flying out there!",
]

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
}


def make_ws_frame(payload_text: str, opcode: int = 0x1) -> bytes:
    """Encode an unmasked server->client RFC 6455 frame."""
    data = payload_text.encode("utf-8")
    length = len(data)
    header = bytearray([0x80 | (opcode & 0x0F)])
    if length < 126:
        header.append(length)
    elif length < 65536:
        header.append(126)
        header.extend(struct.pack("!H", length))
    else:
        header.append(127)
        header.extend(struct.pack("!Q", length))
    return bytes(header) + data


async def read_ws_frame(reader: asyncio.StreamReader):
    """Read one RFC 6455 frame from client. Returns (opcode, payload_bytes) or None on EOF."""
    try:
        hdr = await reader.readexactly(2)
    except (asyncio.IncompleteReadError, ConnectionError, OSError):
        return None

    opcode = hdr[0] & 0x0F
    masked = (hdr[1] & 0x80) != 0
    length = hdr[1] & 0x7F

    try:
        if length == 126:
            ext = await reader.readexactly(2)
            length = struct.unpack("!H", ext)[0]
        elif length == 127:
            ext = await reader.readexactly(8)
            length = struct.unpack("!Q", ext)[0]

        if length > 1_000_000:
            return None

        mask_key = await reader.readexactly(4) if masked else b"\x00\x00\x00\x00"
        payload = bytearray(await reader.readexactly(length))
    except (asyncio.IncompleteReadError, ConnectionError, OSError):
        return None

    if masked:
        for i in range(length):
            payload[i] ^= mask_key[i & 3]

    return opcode, bytes(payload)


def safe_write_frame(writer: asyncio.StreamWriter, frame: bytes) -> bool:
    if writer.is_closing():
        return False
    try:
        writer.write(frame)
        return True
    except Exception:
        return False


async def send_json(writer: asyncio.StreamWriter, obj: dict):
    frame = make_ws_frame(json.dumps(obj, separators=(",", ":")))
    if safe_write_frame(writer, frame):
        try:
            await writer.drain()
        except Exception:
            pass


async def broadcast(room_id: str, obj: dict, exclude_id: str = None):
    room = ROOMS.get(room_id)
    if not room:
        return
    frame = make_ws_frame(json.dumps(obj, separators=(",", ":")))
    dead = []
    for cid, client in list(room.items()):
        if cid == exclude_id:
            continue
        if not safe_write_frame(client["writer"], frame):
            dead.append(cid)
    for cid in dead:
        room.pop(cid, None)
    if not room and room_id in ROOMS:
        ROOMS.pop(room_id, None)
        ROOM_BOTS.pop(room_id, None)


def ensure_room_bots(room_id: str):
    rules = get_room_rules(room_id)
    target_count = max(0, min(len(BOT_PROFILES), int(rules.get("bots", 3))))
    bots = ROOM_BOTS.get(room_id)
    if bots is None:
        bots = []
        ROOM_BOTS[room_id] = bots
    while len(bots) > target_count:
        bots.pop()
    while len(bots) < target_count:
        prof = BOT_PROFILES[len(bots)]
        bots.append({
            "id": f"{room_id}-{prof['id']}",
            "name": prof["name"],
            "color": prof["color"],
            "ship": prof.get("ship", "interceptor"),
            "isBot": True,
            "orbitR": prof["orbitR"],
            "alt": prof["alt"],
            "speed": prof["speed"],
            "phase": prof["phase"],
            "fireTimer": random.uniform(3.0, 7.0),
            "chatTimer": random.uniform(18.0, 42.0),
            "state": None,
        })
    return bots


def quat_from_forward_bank(fx: float, fy: float, fz: float, bank: float = 0.0):
    """Build quaternion rotating local -Z to normalized (fx, fy, fz) with smooth local roll bank."""
    mag = math.sqrt(fx * fx + fy * fy + fz * fz) or 1.0
    fx, fy, fz = fx / mag, fy / mag, fz / mag
    dot = -fz
    if dot > 0.9999:
        qx, qy, qz, qw = 0.0, 0.0, 0.0, 1.0
    elif dot < -0.9999:
        qx, qy, qz, qw = 0.0, 1.0, 0.0, 0.0
    else:
        qx, qy, qz, qw = fy, -fx, 0.0, 1.0 + dot
        qm = math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw) or 1.0
        qx, qy, qz, qw = qx / qm, qy / qm, qz / qm, qw / qm
    if abs(bank) > 0.001:
        hb = bank * 0.5
        rz, rw = math.sin(hb), math.cos(hb)
        # Multiply q * (0, 0, rz, rw)
        nx = qx * rw + qy * rz
        ny = qy * rw - qx * rz
        nz = qw * rz + qz * rw
        nw = qw * rw - qz * rz
        qx, qy, qz, qw = nx, ny, nz, nw
    return [round(qx, 4), round(qy, 4), round(qz, 4), round(qw, 4)]


def compute_bot_state(bot: dict, t: float):
    ang = t * bot["speed"] + bot["phase"]
    cx, cy, cz = 40.0, 0.0, -135.0
    r = bot["orbitR"]
    x = cx + math.cos(ang) * r
    y = cy + bot["alt"] + math.sin(ang * 1.7) * 28.0
    z = cz + math.sin(ang) * r

    vx = -math.sin(ang) * r * bot["speed"]
    vy = math.cos(ang * 1.7) * 28.0 * bot["speed"] * 1.7
    vz = math.cos(ang) * r * bot["speed"]
    bank = -0.36 if bot["speed"] > 0 else 0.36
    q = quat_from_forward_bank(vx, vy, vz, bank)
    boosting = math.sin(t * 0.45 + bot["phase"]) > 0.72

    st = {
        "p": [round(x, 2), round(y, 2), round(z, 2)],
        "q": q,
        "v": [round(vx, 1), round(vy, 1), round(vz, 1)],
        "m": "playing",
        "b": boosting,
        "bp": [],
        "sc": bot.get("ship", "interceptor"),
        "isBot": True,
    }
    bot["state"] = st
    return st, (x, y, z), (vx, vy, vz)


def get_room_roster(room_id: str):
    room = ROOMS.get(room_id, {})
    roster = [
        {
            "id": cid,
            "name": c["name"],
            "color": c["color"],
            "isBot": False,
            "state": c["last_state"],
        }
        for cid, c in room.items()
    ]
    for b in ensure_room_bots(room_id):
        roster.append({
            "id": b["id"],
            "name": b["name"],
            "color": b["color"],
            "isBot": True,
            "state": b["state"],
        })
    return roster


def sanitize_num_list(val, expected_len: int, default):
    if not isinstance(val, list) or len(val) != expected_len:
        return default
    out = []
    for v in val:
        try:
            f = float(v)
            if not math.isfinite(f):
                return default
            out.append(round(f, 4))
        except Exception:
            return default
    return out


async def run_bots_loop():
    """Update AI bot pilots in every active lobby at ~15 Hz."""
    dt = 0.066
    t = 0.0
    while True:
        await asyncio.sleep(dt)
        t += dt
        for room_id in list(ROOMS.keys()):
            room = ROOMS.get(room_id)
            if not room:
                ROOM_BOTS.pop(room_id, None)
                continue
            bots = ensure_room_bots(room_id)
            for b in bots:
                st, pos, vel = compute_bot_state(b, t)
                await broadcast(
                    room_id,
                    {"type": "state", "id": b["id"], "name": b["name"], "color": b["color"], "isBot": True, "s": st},
                )
                b["fireTimer"] -= dt
                if b["fireTimer"] <= 0:
                    b["fireTimer"] = random.uniform(4.0, 9.0)
                    vm = math.sqrt(vel[0] ** 2 + vel[1] ** 2 + vel[2] ** 2) or 1.0
                    dx, dy, dz = vel[0] / vm, vel[1] / vm, vel[2] / vm
                    await broadcast(
                        room_id,
                        {
                            "type": "fire",
                            "id": b["id"],
                            "o": [[round(pos[0] + dx * 2.0, 2), round(pos[1] + dy * 2.0, 2), round(pos[2] + dz * 2.0, 2)]],
                            "d": [round(dx, 4), round(dy, 4), round(dz, 4)],
                            "spd": 230,
                        },
                    )
                b["chatTimer"] -= dt
                if b["chatTimer"] <= 0:
                    b["chatTimer"] = random.uniform(28.0, 65.0)
                    await broadcast(
                        room_id,
                        {
                            "type": "chat",
                            "id": b["id"],
                            "name": b["name"],
                            "color": b["color"],
                            "text": random.choice(BOT_CHAT_LINES),
                        },
                    )


async def handle_websocket(reader: asyncio.StreamReader, writer: asyncio.StreamWriter, headers: dict):
    global NEXT_ID
    ws_key = headers.get("sec-websocket-key")
    if not ws_key:
        writer.close()
        return

    accept = base64.b64encode(hashlib.sha1((ws_key + WS_GUID).encode("utf-8")).digest()).decode("ascii")
    response = (
        "HTTP/1.1 101 Switching Protocols\r\n"
        "Upgrade: websocket\r\n"
        "Connection: Upgrade\r\n"
        f"Sec-WebSocket-Accept: {accept}\r\n"
        "\r\n"
    )
    writer.write(response.encode("ascii"))
    await writer.drain()

    client_id = f"p{NEXT_ID}"
    NEXT_ID += 1
    room_id = "GLOBAL"
    palette = [0x38BDF8, 0x34D399, 0xFBBF24, 0xA78BFA, 0xFB7185, 0xF97316, 0x2DD4BF, 0x60A5FA]
    color = palette[(NEXT_ID - 1) % len(palette)]
    name = f"PILOT-{NEXT_ID - 1}"

    client = {
        "id": client_id,
        "name": name,
        "color": color,
        "ship": "interceptor",
        "writer": writer,
        "last_state": None,
        "last_seen": time.monotonic(),
    }

    def join_room(new_room: str, incoming_rules=None):
        nonlocal room_id
        new_room = (new_room or "GLOBAL").strip().upper()[:16] or "GLOBAL"
        old_room = ROOMS.get(room_id)
        if old_room and client_id in old_room:
            old_room.pop(client_id, None)
            if not old_room:
                ROOMS.pop(room_id, None)
                ROOM_BOTS.pop(room_id, None)
                ROOM_RULES.pop(room_id, None)
        room_id = new_room
        is_new = room_id not in ROOMS
        if is_new and isinstance(incoming_rules, dict):
            r = sanitize_rules(incoming_rules, DEFAULT_RULES)
            r["hostName"] = client["name"]
            ROOM_RULES[room_id] = r
        elif room_id not in ROOM_RULES:
            ROOM_RULES[room_id] = dict(DEFAULT_RULES)
        ROOMS.setdefault(room_id, {})[client_id] = client
        ensure_room_bots(room_id)

    join_room(room_id)

    await send_json(
        writer,
        {
            "type": "welcome",
            "id": client_id,
            "room": room_id,
            "name": name,
            "color": color,
            "rules": get_room_rules(room_id),
            "players": [p for p in get_room_roster(room_id) if p["id"] != client_id],
        },
    )

    try:
        while True:
            frame = await read_ws_frame(reader)
            if frame is None:
                break
            opcode, payload = frame
            client["last_seen"] = time.monotonic()

            if opcode == 0x8:  # Close
                break
            elif opcode == 0x9:  # Ping -> Pong
                safe_write_frame(writer, make_ws_frame("", opcode=0xA))
                continue
            elif opcode != 0x1:
                continue

            try:
                msg = json.loads(payload.decode("utf-8"))
            except Exception:
                continue
            if not isinstance(msg, dict):
                continue

            mtype = msg.get("type")
            if mtype == "join":
                old_room_id = room_id
                new_name = str(msg.get("name", name)).strip()[:18] or name
                new_room = str(msg.get("room", room_id)).strip().upper()[:16] or "GLOBAL"
                new_ship = str(msg.get("ship", client["ship"])).lower()
                if new_ship in VALID_SHIPS:
                    client["ship"] = new_ship
                client["name"] = new_name
                if new_room != old_room_id:
                    await broadcast(old_room_id, {"type": "leave", "id": client_id, "name": new_name}, exclude_id=client_id)
                    join_room(new_room, msg.get("rules"))
                elif isinstance(msg.get("rules"), dict):
                    ROOM_RULES[room_id] = sanitize_rules(msg.get("rules"), get_room_rules(room_id))
                    ROOM_RULES[room_id]["hostName"] = client["name"]
                    ensure_room_bots(room_id)
                    await broadcast(room_id, {"type": "rules", "rules": ROOM_RULES[room_id]})
                await send_json(
                    writer,
                    {
                        "type": "welcome",
                        "id": client_id,
                        "room": room_id,
                        "name": client["name"],
                        "color": color,
                        "rules": get_room_rules(room_id),
                        "players": [p for p in get_room_roster(room_id) if p["id"] != client_id],
                    },
                )
                await broadcast(
                    room_id,
                    {"type": "join", "id": client_id, "name": client["name"], "color": color, "ship": client["ship"]},
                    exclude_id=client_id,
                )
            elif mtype == "set_rules":
                old_bots = {b["id"]: b for b in ROOM_BOTS.get(room_id, [])}
                updated = sanitize_rules(msg.get("rules"), get_room_rules(room_id))
                updated["hostName"] = client["name"]
                ROOM_RULES[room_id] = updated
                new_bots = ensure_room_bots(room_id)
                new_bot_ids = {b["id"] for b in new_bots}
                for bid, b in old_bots.items():
                    if bid not in new_bot_ids:
                        await broadcast(room_id, {"type": "leave", "id": bid, "name": b["name"]})
                await broadcast(room_id, {"type": "rules", "rules": updated})
                await broadcast(
                    room_id,
                    {
                        "type": "chat",
                        "id": "system",
                        "name": "SERVER",
                        "color": 0x38BDF8,
                        "text": f"{client['name']} updated rules: {updated['difficulty'].upper()}, PvP {'ON' if updated['pvp'] else 'OFF'}, {updated['bots']} bots, {updated['speedMult']}x speed",
                    },
                )
            elif mtype == "list_rooms":
                await send_json(writer, {"type": "rooms", "rooms": get_public_rooms_list()})
            elif mtype == "state":
                bp = msg.get("bp", [])
                if not isinstance(bp, list):
                    bp = []
                sc = str(msg.get("sc", client["ship"])).lower()
                if sc not in VALID_SHIPS:
                    sc = "interceptor"
                client["ship"] = sc
                st = {
                    "p": sanitize_num_list(msg.get("p"), 3, [0, 0, 0]),
                    "q": sanitize_num_list(msg.get("q"), 4, [0, 0, 0, 1]),
                    "v": sanitize_num_list(msg.get("v"), 3, [0, 0, 0]),
                    "m": str(msg.get("m", "playing"))[:16],
                    "b": bool(msg.get("b", False)),
                    "bp": [str(k)[:16] for k in bp[:6]],
                    "sc": sc,
                }
                client["last_state"] = st
                await broadcast(
                    room_id,
                    {"type": "state", "id": client_id, "name": client["name"], "color": color, "s": st},
                    exclude_id=client_id,
                )
            elif mtype == "fire":
                origins = msg.get("o", [])
                clean_o = []
                if isinstance(origins, list):
                    for o in origins[:4]:
                        co = sanitize_num_list(o, 3, None)
                        if co is not None:
                            clean_o.append(co)
                if clean_o:
                    await broadcast(
                        room_id,
                        {
                            "type": "fire",
                            "id": client_id,
                            "o": clean_o,
                            "d": sanitize_num_list(msg.get("d"), 3, [0, 0, -1]),
                            "spd": min(500, max(60, float(msg.get("spd", 260) or 260))),
                        },
                        exclude_id=client_id,
                    )
            elif mtype == "chat":
                text = str(msg.get("text", "")).strip()[:160]
                if text:
                    await broadcast(
                        room_id,
                        {"type": "chat", "id": client_id, "name": client["name"], "color": color, "text": text},
                    )
            elif mtype == "hit":
                target_id = msg.get("target")
                room = ROOMS.get(room_id, {})
                target = room.get(target_id)
                if target:
                    await send_json(
                        target["writer"],
                        {"type": "hit", "from": client_id, "fromName": client["name"], "pos": sanitize_num_list(msg.get("pos"), 3, [0, 0, 0])},
                    )
    finally:
        room = ROOMS.get(room_id)
        if room and client_id in room:
            room.pop(client_id, None)
            if not room:
                ROOMS.pop(room_id, None)
                ROOM_BOTS.pop(room_id, None)
                ROOM_RULES.pop(room_id, None)
        await broadcast(room_id, {"type": "leave", "id": client_id, "name": client["name"]}, exclude_id=client_id)
        try:
            writer.close()
            await writer.wait_closed()
        except Exception:
            pass


async def handle_http(reader: asyncio.StreamReader, writer: asyncio.StreamWriter):
    # Disable Nagle's algorithm so small WebSocket packets send immediately
    sock = writer.get_extra_info("socket")
    if sock is not None:
        try:
            sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        except Exception:
            pass

    try:
        raw = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=10.0)
    except Exception:
        writer.close()
        return

    lines = raw.decode("iso-8859-1", errors="replace").split("\r\n")
    if not lines or not lines[0]:
        writer.close()
        return

    parts = lines[0].split(" ")
    if len(parts) < 2:
        writer.close()
        return

    method, target = parts[0], parts[1]
    headers = {}
    for line in lines[1:]:
        if ":" in line:
            k, v = line.split(":", 1)
            headers[k.strip().lower()] = v.strip()

    parsed = urllib.parse.urlparse(target)
    path = parsed.path

    if path == "/ws" and headers.get("upgrade", "").lower() == "websocket":
        await handle_websocket(reader, writer, headers)
        return

    if method not in ("GET", "HEAD"):
        writer.write(b"HTTP/1.1 405 Method Not Allowed\r\nContent-Length: 0\r\n\r\n")
        await writer.drain()
        writer.close()
        return

    if path == "/api/rooms":
        body = json.dumps({"rooms": get_public_rooms_list()}).encode("utf-8")
        writer.write(
            b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nCache-Control: no-store\r\n"
            + f"Content-Length: {len(body)}\r\nConnection: close\r\n\r\n".encode("ascii")
            + body
        )
        await writer.drain()
        writer.close()
        return

    if path == "/api/status":
        body = json.dumps(
            {
                "rooms": {rid: {"humans": len(r), "bots": len(ROOM_BOTS.get(rid, []))} for rid, r in ROOMS.items()},
                "totalPlayers": sum(len(r) for r in ROOMS.values()),
                "totalBots": sum(len(b) for b in ROOM_BOTS.values()),
            }
        ).encode("utf-8")
        writer.write(
            b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nCache-Control: no-store\r\n"
            + f"Content-Length: {len(body)}\r\nConnection: close\r\n\r\n".encode("ascii")
            + body
        )
        await writer.drain()
        writer.close()
        return

    rel = path.lstrip("/") or "index.html"
    file_path = (ROOT / rel).resolve()
    if not str(file_path).startswith(str(ROOT)) or not file_path.is_file():
        body = b"404 Not Found"
        writer.write(
            b"HTTP/1.1 404 Not Found\r\nContent-Type: text/plain\r\n"
            + f"Content-Length: {len(body)}\r\nConnection: close\r\n\r\n".encode("ascii")
            + body
        )
        await writer.drain()
        writer.close()
        return

    ext = file_path.suffix.lower()
    ctype = MIME_TYPES.get(ext) or mimetypes.guess_type(str(file_path))[0] or "application/octet-stream"
    data = file_path.read_bytes()
    header = (
        f"HTTP/1.1 200 OK\r\n"
        f"Content-Type: {ctype}\r\n"
        f"Content-Length: {len(data)}\r\n"
        f"Cache-Control: no-cache\r\n"
        f"Connection: close\r\n\r\n"
    ).encode("ascii")
    writer.write(header)
    if method == "GET":
        writer.write(data)
    await writer.drain()
    writer.close()


async def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else int(os.environ.get("PORT", "8765"))
    host = "127.0.0.1"
    if "--lan" in sys.argv or os.environ.get("PORT"):
        host = "0.0.0.0"

    bot_task = asyncio.create_task(run_bots_loop())
    server = await asyncio.start_server(handle_http, host, port)
    print(f"SpaceShipZ Multiplayer Server running on http://{host}:{port}  (WebSocket: ws://{host}:{port}/ws)", flush=True)
    try:
        async with server:
            await server.serve_forever()
    finally:
        bot_task.cancel()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
