#!/usr/bin/env python3
"""
SpaceShipZ — Zero-Dependency Async HTTP + WebSocket Multiplayer Server
Serves static game files AND relays real-time RFC 6455 WebSocket room state.
Run: python server.py [port]
"""

import asyncio
import base64
import hashlib
import json
import mimetypes
import os
import struct
import sys
import time
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

# Active rooms: room_id -> dict[client_id, dict]
ROOMS = {}
NEXT_ID = 1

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


def make_ws_frame(payload_text: str) -> bytes:
    """Encode a UTF-8 text message as an unmasked server->client RFC 6455 frame."""
    data = payload_text.encode("utf-8")
    length = len(data)
    header = bytearray([0x81])  # FIN=1, opcode=1 (text)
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
    except (asyncio.IncompleteReadError, ConnectionError):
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

        if length > 2_000_000:
            return None

        mask_key = await reader.readexactly(4) if masked else b"\x00\x00\x00\x00"
        payload = bytearray(await reader.readexactly(length))
    except (asyncio.IncompleteReadError, ConnectionError):
        return None

    if masked:
        for i in range(length):
            payload[i] ^= mask_key[i & 3]

    return opcode, bytes(payload)


async def send_json(writer: asyncio.StreamWriter, obj: dict):
    try:
        writer.write(make_ws_frame(json.dumps(obj, separators=(",", ":"))))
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
        try:
            client["writer"].write(frame)
        except Exception:
            dead.append(cid)
    for cid in dead:
        room.pop(cid, None)


def get_room_roster(room_id: str):
    room = ROOMS.get(room_id, {})
    return [
        {
            "id": cid,
            "name": c["name"],
            "color": c["color"],
            "state": c["last_state"],
        }
        for cid, c in room.items()
    ]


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
        "writer": writer,
        "last_state": None,
    }

    def join_room(new_room: str):
        nonlocal room_id
        new_room = (new_room or "GLOBAL").strip().upper()[:16] or "GLOBAL"
        old_room = ROOMS.get(room_id)
        if old_room and client_id in old_room:
            old_room.pop(client_id, None)
            if not old_room:
                ROOMS.pop(room_id, None)
        room_id = new_room
        ROOMS.setdefault(room_id, {})[client_id] = client

    join_room(room_id)

    await send_json(
        writer,
        {
            "type": "welcome",
            "id": client_id,
            "room": room_id,
            "name": name,
            "color": color,
            "players": [p for p in get_room_roster(room_id) if p["id"] != client_id],
        },
    )

    try:
        while True:
            frame = await read_ws_frame(reader)
            if frame is None:
                break
            opcode, payload = frame

            if opcode == 0x8:  # Close
                break
            elif opcode == 0x9:  # Ping -> Pong
                try:
                    writer.write(b"\x8A\x00")
                    await writer.drain()
                except Exception:
                    break
                continue
            elif opcode != 0x1:  # Ignore non-text
                continue

            try:
                msg = json.loads(payload.decode("utf-8"))
            except Exception:
                continue

            mtype = msg.get("type")
            if mtype == "join":
                old_room_id = room_id
                new_name = str(msg.get("name", name)).strip()[:18] or name
                new_room = str(msg.get("room", room_id)).strip().upper()[:16] or "GLOBAL"
                client["name"] = new_name
                if new_room != old_room_id:
                    await broadcast(old_room_id, {"type": "leave", "id": client_id, "name": new_name}, exclude_id=client_id)
                    join_room(new_room)
                await send_json(
                    writer,
                    {
                        "type": "welcome",
                        "id": client_id,
                        "room": room_id,
                        "name": client["name"],
                        "color": color,
                        "players": [p for p in get_room_roster(room_id) if p["id"] != client_id],
                    },
                )
                await broadcast(
                    room_id,
                    {"type": "join", "id": client_id, "name": client["name"], "color": color},
                    exclude_id=client_id,
                )
            elif mtype == "state":
                st = {
                    "p": msg.get("p", [0, 0, 0]),
                    "q": msg.get("q", [0, 0, 0, 1]),
                    "v": msg.get("v", [0, 0, 0]),
                    "m": msg.get("m", "playing"),
                    "b": bool(msg.get("b", False)),
                    "bp": msg.get("bp", []),  # broken part keys
                }
                client["last_state"] = st
                await broadcast(
                    room_id,
                    {"type": "state", "id": client_id, "name": client["name"], "color": color, "s": st},
                    exclude_id=client_id,
                )
            elif mtype == "fire":
                await broadcast(
                    room_id,
                    {
                        "type": "fire",
                        "id": client_id,
                        "o": msg.get("o", []),
                        "d": msg.get("d", [0, 0, -1]),
                        "spd": msg.get("spd", 260),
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
                        {"type": "hit", "from": client_id, "fromName": client["name"], "pos": msg.get("pos", [0, 0, 0])},
                    )
    finally:
        room = ROOMS.get(room_id)
        if room and client_id in room:
            room.pop(client_id, None)
            if not room:
                ROOMS.pop(room_id, None)
        await broadcast(room_id, {"type": "leave", "id": client_id, "name": client["name"]}, exclude_id=client_id)
        try:
            writer.close()
            await writer.wait_closed()
        except Exception:
            pass


async def handle_http(reader: asyncio.StreamReader, writer: asyncio.StreamWriter):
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

    # WebSocket upgrade endpoint
    if path == "/ws" and headers.get("upgrade", "").lower() == "websocket":
        await handle_websocket(reader, writer, headers)
        return

    if method not in ("GET", "HEAD"):
        writer.write(b"HTTP/1.1 405 Method Not Allowed\r\nContent-Length: 0\r\n\r\n")
        await writer.drain()
        writer.close()
        return

    # Simple status API
    if path == "/api/status":
        body = json.dumps(
            {
                "rooms": {rid: len(r) for rid, r in ROOMS.items()},
                "totalPlayers": sum(len(r) for r in ROOMS.values()),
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

    # Serve static files safely from ROOT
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

    server = await asyncio.start_server(handle_http, host, port)
    print(f"SpaceShipZ Multiplayer Server running on http://{host}:{port}  (WebSocket: ws://{host}:{port}/ws)", flush=True)
    async with server:
        await server.serve_forever()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
