import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { MemberRole } from "@prisma/client";
import { randomInt } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { CreateGroupDto } from "./dto/create-group.dto";
import { JoinGroupDto } from "./dto/join-group.dto";

const MAX_MEMBERS = 5;
// no 0/O or 1/I so codes are easy to read and type
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

@Injectable()
export class GroupsService {
  constructor(private readonly prisma: PrismaService) {}

  // Used by every later module: throws 403 unless the user is in the group
  async checkMember(groupId: string, userId: string) {
    const membership = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });

    if (!membership) {
      throw new ForbiddenException("You are not a member of this group");
    }

    return membership;
  }

  async create(userId: string, dto: CreateGroupDto) {
    const inviteCode = await this.generateInviteCode();

    return this.prisma.group.create({
      data: {
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        inviteCode,
        ownerId: userId,
        members: { create: { userId, role: MemberRole.OWNER } },
      },
    });
  }

  async findMine(userId: string) {
    const groups = await this.prisma.group.findMany({
      where: { members: { some: { userId } } },
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { members: true } },
        members: { where: { userId }, select: { role: true } },
      },
    });

    return groups.map((group) => ({
      id: group.id,
      name: group.name,
      description: group.description,
      memberCount: group._count.members,
      myRole: group.members[0]?.role,
      createdAt: group.createdAt,
    }));
  }

  async findOne(groupId: string, userId: string) {
    const membership = await this.checkMember(groupId, userId);

    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      include: {
        members: {
          orderBy: { joinedAt: "asc" },
          include: { user: { select: { id: true, name: true } } },
        },
      },
    });

    if (!group) {
      throw new NotFoundException("Group not found");
    }

    return {
      id: group.id,
      name: group.name,
      description: group.description,
      inviteCode: group.inviteCode,
      ownerId: group.ownerId,
      createdAt: group.createdAt,
      myRole: membership.role,
      maxMembers: MAX_MEMBERS,
      members: group.members.map((member) => ({
        userId: member.user.id,
        name: member.user.name,
        role: member.role,
        joinedAt: member.joinedAt,
      })),
    };
  }

  async join(userId: string, dto: JoinGroupDto) {
    const group = await this.prisma.group.findUnique({
      where: { inviteCode: dto.inviteCode },
      include: { _count: { select: { members: true } } },
    });

    if (!group) {
      throw new NotFoundException("Invalid invite code");
    }

    const existing = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: group.id, userId } },
    });

    if (existing) {
      throw new ConflictException("You are already in this group");
    }

    if (group._count.members >= MAX_MEMBERS) {
      throw new ConflictException("This group is full");
    }

    await this.prisma.groupMember.create({
      data: { groupId: group.id, userId, role: MemberRole.MEMBER },
    });

    return { id: group.id, name: group.name };
  }

  // Leave the group (target = yourself) or, as the owner, remove someone
  async removeMember(groupId: string, targetUserId: string, callerId: string) {
    const caller = await this.checkMember(groupId, callerId);
    const isLeaving = targetUserId === callerId;

    if (!isLeaving && caller.role !== MemberRole.OWNER) {
      throw new ForbiddenException("Only the owner can remove members");
    }

    const target = isLeaving
      ? caller
      : await this.prisma.groupMember.findUnique({
          where: { groupId_userId: { groupId, userId: targetUserId } },
        });

    if (!target) {
      throw new NotFoundException("That user is not in this group");
    }

    if (isLeaving && caller.role === MemberRole.OWNER) {
      const memberCount = await this.prisma.groupMember.count({ where: { groupId } });

      if (memberCount > 1) {
        throw new BadRequestException(
          "The owner can't leave while other members remain. Remove them first.",
        );
      }

      await this.prisma.group.delete({ where: { id: groupId } });
      return { message: "Group deleted because you were the last member" };
    }

    await this.prisma.groupMember.delete({ where: { id: target.id } });
    return { message: isLeaving ? "You left the group" : "Member removed" };
  }

  private async generateInviteCode() {
    for (let attempt = 0; attempt < 5; attempt++) {
      let code = "";
      for (let i = 0; i < 6; i++) {
        code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
      }

      const taken = await this.prisma.group.findUnique({ where: { inviteCode: code } });
      if (!taken) {
        return code;
      }
    }

    throw new Error("Could not generate a unique invite code");
  }
}