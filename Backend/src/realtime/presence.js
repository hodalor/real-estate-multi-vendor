/** userId → Set of socket ids */
const socketsByUser = new Map();
/** socketId → userId */
const userBySocket = new Map();

export function addPresence(userId, socketId) {
  const id = String(userId);
  if (!socketsByUser.has(id)) socketsByUser.set(id, new Set());
  socketsByUser.get(id).add(socketId);
  userBySocket.set(socketId, id);
  return socketsByUser.get(id).size;
}

export function removePresence(socketId) {
  const userId = userBySocket.get(socketId);
  userBySocket.delete(socketId);
  if (!userId) return { userId: null, remaining: 0, wentOffline: false };
  const set = socketsByUser.get(userId);
  if (set) {
    set.delete(socketId);
    if (!set.size) socketsByUser.delete(userId);
  }
  const remaining = socketsByUser.get(userId)?.size || 0;
  return { userId, remaining, wentOffline: remaining === 0 };
}

export function isOnline(userId) {
  return socketsByUser.has(String(userId));
}

export function onlineUserIds(ids = []) {
  return ids.map(String).filter((id) => socketsByUser.has(id));
}
