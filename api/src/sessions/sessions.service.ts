import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { MemberRole } from "@prisma/client";
import { GroupsService } from "../groups/groups.service";
import { PrismaService } from "../prisma/prisma.service";
import { StageService } from "../stage/stage.service";

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly groups: GroupsService,
    private readonly stage: StageService,
  ) {}

  findOpen(groupId: string) {
    return this.prisma.studySession.findFirst({
      where: { groupId, endedAt: null },
      orderBy: { startedAt: "desc" },
    });
  }

  // Returns the open session, or creates one. Only members can start.
  async start(groupId: string, userId: string) {
    await this.groups.checkMember(groupId, userId);

    const open = await this.findOpen(groupId);
    if (open) {
      return open;
    }

    return this.prisma.studySession.create({
      data: { groupId, startedById: userId },
    });
  }

  async end(sessionId: string, userId: string) {
    const session = await this.prisma.studySession.findUnique({ where: { id: sessionId } });
    if (!session) {
      throw new NotFoundException("Session not found");
    }

    const membership = await this.groups.checkMember(session.groupId, userId);

    if (session.endedAt) {
      return session;
    }

    if (session.startedById !== userId && membership.role !== MemberRole.OWNER) {
      throw new ForbiddenException(
        "Only the person who started the session or the group owner can end it",
      );
    }

    const ended = await this.prisma.studySession.update({
      where: { id: sessionId },
      data: { endedAt: new Date() },
    });

    this.stage.clear(session.groupId);
    return ended;
  }
    // Brings the Study Agent in or sends it away (starts a session if none is open)
  async setAgentEnabled(groupId: string, userId: string, enabled: boolean) {
    const session = await this.start(groupId, userId);

    return this.prisma.studySession.update({
      where: { id: session.id },
      data: { agentEnabled: enabled },
    });
  }
}