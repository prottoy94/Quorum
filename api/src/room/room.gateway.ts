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
  WsException,
} from "@nestjs/websockets";
import { MemberRole } from "@prisma/client";
import { Server, Socket } from "socket.io";
import { AgentService } from "../agent/agent.service";
import type { AgentMaterial } from "../agent/agent.service";
import { GroupsService } from "../groups/groups.service";
import { MaterialsService } from "../materials/materials.service";
import { MessagesService } from "../messages/messages.service";
import { NotesService } from "../notes/notes.service";
import { PrismaService } from "../prisma/prisma.service";
import { SessionsService } from "../sessions/sessions.service";
import { StageService } from "../stage/stage.service";
import type { StageType } from "../stage/stage.service";
import {
  AgentAskDto,
  AgentToggleDto,
  ChatSendDto,
  GroupRoomDto,
  MaterialPageDto,
  NoteLiveDto,
  StageShowDto,
} from "./dto/room.dto";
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
    private readonly notes: NotesService,
    private readonly materials: MaterialsService,
    private readonly stage: StageService,
    private readonly agent: AgentService,
    private readonly presence: PresenceService,
  ) {}

  afterInit(server: Server) {
    // 1) every new connection must carry a valid token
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

    // 2) whenever the stage changes (from a socket OR from REST), tell the room
    this.stage.changes$.subscribe(({ groupId, stage }) => {
      server.to(this.roomName(groupId)).emit("stage:changed", { stage });
    });
  }

  // ======================= room + chat =======================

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
      stage: this.stage.get(body.groupId),
      agent: {
        enabled: session?.agentEnabled ?? false,
        busy: this.agent.isBusy(body.groupId),
      },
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
    this.toRoom(body.groupId).emit("chat:new", { message });
  }

  // ======================= main screen =======================

  @SubscribeMessage("stage:show")
  async onStageShow(@ConnectedSocket() client: Socket, @MessageBody() body: StageShowDto) {
    const user = this.userOf(client);
    await this.groups.checkMember(body.groupId, user.id);

    switch (body.type) {
      case "note":
        await this.notes.assertCanPresent(body.itemId, body.groupId, user.id);
        break;
      case "material":
        await this.materials.assertInGroup(body.itemId, body.groupId);
        break;
      case "screen":
        if (body.itemId !== user.id) {
          throw new WsException("You can only share your own screen");
        }
        break;
      default:
        throw new WsException("Unknown stage type");
    }

    this.stage.show(body.groupId, {
      type: body.type as StageType,
      itemId: body.itemId,
      page: body.type === "material" ? 1 : undefined,
      sharedBy: { userId: user.id, name: user.name },
    });
  }

  @SubscribeMessage("stage:clear")
  async onStageClear(@ConnectedSocket() client: Socket, @MessageBody() body: GroupRoomDto) {
    const user = this.userOf(client);

    const current = this.stage.get(body.groupId);
    if (!current) {
      return;
    }

    const membership = await this.groups.checkMember(body.groupId, user.id);
    if (current.sharedBy.userId !== user.id && membership.role !== MemberRole.OWNER) {
      throw new WsException("Only the presenter or the group owner can stop sharing");
    }

    this.stage.clear(body.groupId);
  }

  // The presenter types in the note on stage: pass it on to everyone else (not saved here)
  @SubscribeMessage("note:live")
  onNoteLive(@ConnectedSocket() client: Socket, @MessageBody() body: NoteLiveDto) {
    const user = this.userOf(client);
    const current = this.stage.get(body.groupId);

    if (
      !current ||
      current.type !== "note" ||
      current.itemId !== body.noteId ||
      current.sharedBy.userId !== user.id
    ) {
      throw new WsException("Only the presenter can edit the note on the main screen");
    }

    client.to(this.roomName(body.groupId)).emit("note:updated", {
      noteId: body.noteId,
      content: body.content,
    });
  }

  // The presenter turned the page of the file on stage: everyone follows
  @SubscribeMessage("material:page")
  onMaterialPage(@ConnectedSocket() client: Socket, @MessageBody() body: MaterialPageDto) {
    const user = this.userOf(client);
    const current = this.stage.get(body.groupId);

    if (!current || current.type !== "material" || current.sharedBy.userId !== user.id) {
      throw new WsException("Only the presenter can change the page");
    }

    this.stage.setPage(body.groupId, body.page);
    client.to(this.roomName(body.groupId)).emit("material:page", { page: body.page });
  }

  // ======================= study agent =======================

  @SubscribeMessage("agent:toggle")
  async onAgentToggle(@ConnectedSocket() client: Socket, @MessageBody() body: AgentToggleDto) {
    const user = this.userOf(client);
    await this.groups.checkMember(body.groupId, user.id);

    if (!body.enabled && this.agent.isBusy(body.groupId)) {
      throw new WsException("Wait for the Study Agent to finish its answer first");
    }

    const session = await this.sessions.setAgentEnabled(body.groupId, user.id, body.enabled);
    const message = await this.messages.createSystem(
      body.groupId,
      session.id,
      body.enabled
        ? `${user.name} brought the Study Agent into the room`
        : `${user.name} sent the Study Agent away`,
    );

    this.emitAgentStatus(body.groupId, body.enabled, false, message);
  }

  @SubscribeMessage("agent:ask")
  async onAgentAsk(@ConnectedSocket() client: Socket, @MessageBody() body: AgentAskDto) {
    const user = this.userOf(client);
    await this.groups.checkMember(body.groupId, user.id);

    const session = await this.sessions.findOpen(body.groupId);
    if (!session?.agentEnabled) {
      throw new WsException("Bring the Study Agent into the room first");
    }

    const material = await this.pickMaterial(body.groupId, body.materialId, body.withoutMaterial);

    // one answer at a time per group
    if (!this.agent.tryStart(body.groupId)) {
      throw new WsException("The Study Agent is already answering. Please wait.");
    }
    this.emitAgentStatus(body.groupId, true, true);

    let questionId = "";
    let streamed = "";

    try {
      const question = await this.messages.createAgentQuestion(
        body.groupId,
        session.id,
        user.id,
        body.question,
        material?.material_id ?? null,
      );
      questionId = question.id;
      this.toRoom(body.groupId).emit("agent:question", { message: question });

      const events = this.agent.askStream({
        thread_id: session.id,
        group_id: body.groupId,
        user_name: user.name,
        message: body.question,
        materials: material ? [material] : [],
      });

      for await (const event of events) {
        if (event.type === "token") {
          streamed += event.content;
          this.toRoom(body.groupId).emit("agent:token", { questionId, token: event.content });
        } else if (event.type === "done") {
          const message = await this.messages.createAgentAnswer(
            body.groupId,
            session.id,
            event.answer || streamed,
            material?.material_id ?? null,
          );
          this.toRoom(body.groupId).emit("agent:done", { questionId, message });
        } else {
          this.toRoom(body.groupId).emit("agent:error", { questionId, error: event.message });
        }
      }
    } catch (error) {
      this.logger.error(`Agent question failed: ${String(error)}`);
      this.toRoom(body.groupId).emit("agent:error", {
        questionId,
        error: "Something went wrong while asking the Study Agent.",
      });
    } finally {
      this.agent.finish(body.groupId);
      this.emitAgentStatus(body.groupId, true, false);
    }
  }

  // ======================= connection life cycle =======================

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

  // ======================= helpers =======================

  // The file the agent should read: the one asked for, else the one on the main screen, else none
  private async pickMaterial(
    groupId: string,
    materialId?: string,
    withoutMaterial?: boolean,
  ): Promise<AgentMaterial | null> {
    if (withoutMaterial) {
      return null;
    }
    if (materialId) {
      return this.materials.getForAgent(materialId, groupId);
    }

    const onStage = this.stage.get(groupId);
    if (onStage?.type === "material") {
      return this.materials.getForAgent(onStage.itemId, groupId);
    }

    return null;
  }

  private emitAgentStatus(groupId: string, enabled: boolean, busy: boolean, message?: unknown) {
    this.toRoom(groupId).emit("agent:status", { enabled, busy, message });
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

  private async broadcastPresence(groupId: string) {
    try {
      const members = await this.prisma.groupMember.findMany({
        where: { groupId },
        orderBy: { joinedAt: "asc" },
        include: { user: { select: { id: true, name: true } } },
      });
      const online = this.presence.onlineUserIds(groupId);

      this.toRoom(groupId).emit("room:presence", {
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

  private toRoom(groupId: string) {
    return this.server.to(this.roomName(groupId));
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