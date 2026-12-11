import { Injectable } from "@nestjs/common";
import { Channel, MessageRole, Prisma } from "@prisma/client";
import { GroupsService } from "../groups/groups.service";
import { PrismaService } from "../prisma/prisma.service";

const withSender = { user: { select: { id: true, name: true } } } satisfies Prisma.MessageInclude;
type MessageWithSender = Prisma.MessageGetPayload<{ include: typeof withSender }>;

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly groups: GroupsService,
  ) {}

  // ---------- group chat ----------

  async createChat(groupId: string, userId: string, content: string) {
    await this.groups.checkMember(groupId, userId);

    const session = await this.prisma.studySession.findFirst({
      where: { groupId, endedAt: null },
      select: { id: true },
    });

    const message = await this.prisma.message.create({
      data: {
        groupId,
        sessionId: session?.id,
        userId,
        channel: Channel.CHAT,
        role: MessageRole.USER,
        content,
      },
      include: withSender,
    });

    return this.serialize(message);
  }

  // ---------- study agent tab ----------

  createAgentQuestion(
    groupId: string,
    sessionId: string,
    userId: string,
    content: string,
    materialId: string | null,
  ) {
    return this.createAgentMessage({ groupId, sessionId, userId, role: MessageRole.USER, content, materialId });
  }

  createAgentAnswer(groupId: string, sessionId: string, content: string, materialId: string | null) {
    return this.createAgentMessage({ groupId, sessionId, userId: null, role: MessageRole.AGENT, content, materialId });
  }

  // e.g. "Rahim brought the Study Agent into the room"
  createSystem(groupId: string, sessionId: string, content: string) {
    return this.createAgentMessage({ groupId, sessionId, userId: null, role: MessageRole.SYSTEM, content, materialId: null });
  }

  // ---------- history ----------

  async history(groupId: string, userId: string, channel: Channel, limit: number) {
    await this.groups.checkMember(groupId, userId);

    // newest N messages, then flipped so the chat reads oldest -> newest
    const rows = await this.prisma.message.findMany({
      where: { groupId, channel },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: withSender,
    });

    return rows.reverse().map((row) => this.serialize(row));
  }

  private async createAgentMessage(input: {
    groupId: string;
    sessionId: string;
    userId: string | null;
    role: MessageRole;
    content: string;
    materialId: string | null;
  }) {
    const message = await this.prisma.message.create({
      data: {
        groupId: input.groupId,
        sessionId: input.sessionId,
        userId: input.userId,
        channel: Channel.AGENT,
        role: input.role,
        content: input.content,
        materialId: input.materialId,
      },
      include: withSender,
    });

    return this.serialize(message);
  }

  private serialize(message: MessageWithSender) {
    return {
      id: message.id,
      groupId: message.groupId,
      sessionId: message.sessionId,
      channel: message.channel,
      role: message.role,
      content: message.content,
      materialId: message.materialId,
      createdAt: message.createdAt,
      user: message.user,
    };
  }
}