import { Logger, UseFilters, UsePipes, ValidationPipe } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import { Server, Socket } from "socket.io";
import { GroupsService } from "../groups/groups.service";
import { MessagesService } from "../messages/messages.service";
import { PrismaService } from "../prisma/prisma.service";
import { SessionsService } from "../sessions/sessions.service";
import { ChatSendDto, GroupRoomDto } from "./dto/room.dto";
import { PresenceService } from "./presence.service";
import { WsErrorFilter } from "./ws-error.filter";

interface SocketUser {
  id: string;
  name: string;
}

@UseFilters(new WsErrorFilter())
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
// dev origin; in Phase 8 (deploy) this comes from WEB_URL
@WebSocketGateway({ cors: { origin: ["http://localhost:3000"], credentials: true } })
export class RoomGateway implements OnGatewayInit, OnGatewayDisconnect {
  private readonly logger = new Logger(RoomGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly groups: GroupsService,
    private readonly sessions: SessionsService,
    private readonly messages: MessagesService,
    private readonly presence: PresenceService,
  ) {}

  // Runs for every new connection. Bad token = connection refused.
  afterInit(server: Server) {
    server.use(async (socket, next) => {
      try {
        const token: unknown = socket.handshake.auth?.token;
        if (typeof token !== "string") {
          throw new Error("Missing token");
        }

        const payload = await this.jwt.verifyAsync<{ sub: string }>(token);
        const user = await this.prisma.user.findUnique({
          where: { id: payload.sub },
          select: { id: true, name: true },
        });
        if (!user) {
          throw new Error("Unknown user");
        }

        socket.data.user = user;
        socket.data.groups = new Set<string>();
        next();
      } catch {
        next(new Error("Unauthorized"));
      }
    });
  }

  @SubscribeMessage("room:join")
  async onJoin(@ConnectedSocket() client: Socket, @MessageBody() body: GroupRoomDto) {
    const user = this.userOf(client);
    await this.groups.checkMember(body.groupId, user.id);

    await client.join(this.roomName(body.groupId));
    this.groupsOf(client).add(body.groupId);
    this.presence.join(body.groupId, user.id, client.id);

    await this.broadcastPresence(body.groupId);

    const session = await this.sessions.findOpen(body.groupId);
    client.emit("room:state", {
      stage: null, // filled in on Day 4
      agent: { enabled: session?.agentEnabled ?? false, busy: false },
    });
  }

  @SubscribeMessage("room:leave")
  async onLeave(@ConnectedSocket() client: Socket, @MessageBody() body: GroupRoomDto) {
    await this.leaveRoom(client, body.groupId);
  }

  @SubscribeMessage("chat:send")
  async onChat(@ConnectedSocket() client: Socket, @MessageBody() body: ChatSendDto) {
    const user = this.userOf(client);
    const message = await this.messages.createChat(body.groupId, user.id, body.content);
    this.server.to(this.roomName(body.groupId)).emit("chat:new", { message });
  }

  async handleDisconnect(client: Socket) {
    const user = this.userOf(client);
    if (!user) {
      return;
    }

    for (const groupId of [...this.groupsOf(client)]) {
      this.presence.leave(groupId, user.id, client.id);
      await this.broadcastPresence(groupId);
    }
  }

  private async leaveRoom(client: Socket, groupId: string) {
    if (!this.groupsOf(client).has(groupId)) {
      return;
    }

    const user = this.userOf(client);
    await client.leave(this.roomName(groupId));
    this.groupsOf(client).delete(groupId);
    this.presence.leave(groupId, user.id, client.id);
    await this.broadcastPresence(groupId);
  }

  // Tells everyone in the room who is online (all group members, online or not)
  private async broadcastPresence(groupId: string) {
    try {
      const members = await this.prisma.groupMember.findMany({
        where: { groupId },
        orderBy: { joinedAt: "asc" },
        include: { user: { select: { id: true, name: true } } },
      });
      const online = this.presence.onlineUserIds(groupId);

      this.server.to(this.roomName(groupId)).emit("room:presence", {
        members: members.map((member) => ({
          userId: member.user.id,
          name: member.user.name,
          online: online.has(member.user.id),
        })),
      });
    } catch (error) {
      this.logger.error(`Could not broadcast presence: ${String(error)}`);
    }
  }

  private roomName(groupId: string) {
    return `group:${groupId}`;
  }

  private userOf(client: Socket) {
    return client.data.user as SocketUser;
  }

  private groupsOf(client: Socket) {
    return client.data.groups as Set<string>;
  }
}