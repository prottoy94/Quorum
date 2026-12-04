import { Injectable } from "@nestjs/common";

@Injectable()
export class PresenceService {
  // groupId -> userId -> ids of that user's open sockets (browser tabs)
  private readonly rooms = new Map<string, Map<string, Set<string>>>();

  join(groupId: string, userId: string, socketId: string) {
    let room = this.rooms.get(groupId);
    if (!room) {
      room = new Map();
      this.rooms.set(groupId, room);
    }

    let sockets = room.get(userId);
    if (!sockets) {
      sockets = new Set();
      room.set(userId, sockets);
    }

    sockets.add(socketId);
  }

  leave(groupId: string, userId: string, socketId: string) {
    const room = this.rooms.get(groupId);
    const sockets = room?.get(userId);
    if (!room || !sockets) {
      return;
    }

    sockets.delete(socketId);
    if (sockets.size === 0) {
      room.delete(userId);
    }
    if (room.size === 0) {
      this.rooms.delete(groupId);
    }
  }

  onlineUserIds(groupId: string): Set<string> {
    return new Set(this.rooms.get(groupId)?.keys() ?? []);
  }
}