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