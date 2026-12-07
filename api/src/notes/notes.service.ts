import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { GroupsService } from "../groups/groups.service";
import { PrismaService } from "../prisma/prisma.service";
import { StageService } from "../stage/stage.service";
import { CreateNoteDto } from "./dto/create-note.dto";
import { UpdateNoteDto } from "./dto/update-note.dto";

const EMPTY_DOC = { type: "doc", content: [{ type: "paragraph" }] };

const withOwner = { owner: { select: { id: true, name: true } } } satisfies Prisma.NoteInclude;
type NoteWithOwner = Prisma.NoteGetPayload<{ include: typeof withOwner }>;

@Injectable()
export class NotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly groups: GroupsService,
    private readonly stage: StageService,
  ) {}

  async create(userId: string, dto: CreateNoteDto) {
    if (dto.groupId) {
      await this.groups.checkMember(dto.groupId, userId);
    }

    const note = await this.prisma.note.create({
      data: {
        ownerId: userId,
        groupId: dto.groupId ?? null,
        title: dto.title?.trim() || "Untitled note",
        content: (dto.content ?? EMPTY_DOC) as Prisma.InputJsonValue,
      },
      include: withOwner,
    });

    return this.serialize(note);
  }

  async findMine(userId: string) {
    const notes = await this.prisma.note.findMany({
      where: { ownerId: userId },
      orderBy: { updatedAt: "desc" },
      include: withOwner,
    });

    return notes.map((note) => this.summarize(note));
  }

  async findShared(groupId: string, userId: string) {
    await this.groups.checkMember(groupId, userId);

    const notes = await this.prisma.note.findMany({
      where: { groupId },
      orderBy: { updatedAt: "desc" },
      include: withOwner,
    });

    return notes.map((note) => this.summarize(note));
  }

  // The owner can always read it; others only if it is shared with a group they are in
  async findOne(noteId: string, userId: string) {
    const note = await this.prisma.note.findUnique({ where: { id: noteId }, include: withOwner });
    if (!note) {
      throw new NotFoundException("Note not found");
    }

    if (note.ownerId !== userId) {
      if (!note.groupId) {
        throw new ForbiddenException("This note is private");
      }
      await this.groups.checkMember(note.groupId, userId);
    }

    return this.serialize(note);
  }

  async update(noteId: string, userId: string, dto: UpdateNoteDto) {
    const note = await this.getOwned(noteId, userId);

    const data: Prisma.NoteUncheckedUpdateInput = {};

    if (dto.title !== undefined) {
      data.title = dto.title.trim() || "Untitled note";
    }
    if (dto.content !== undefined) {
      data.content = dto.content as Prisma.InputJsonValue;
    }
    if (dto.groupId !== undefined) {
      if (dto.groupId !== null) {
        await this.groups.checkMember(dto.groupId, userId);
      }
      data.groupId = dto.groupId;
    }

    const updated = await this.prisma.note.update({
      where: { id: noteId },
      data,
      include: withOwner,
    });

    // un-shared or moved to another group while on the main screen: take it off
    if (dto.groupId !== undefined && dto.groupId !== note.groupId) {
      this.stage.clearIfItem(noteId);
    }

    return this.serialize(updated);
  }

  async remove(noteId: string, userId: string) {
    await this.getOwned(noteId, userId);

    await this.prisma.note.delete({ where: { id: noteId } });
    this.stage.clearIfItem(noteId);

    return { message: "Note deleted" };
  }

  // Used by the socket gateway before a note goes on the main screen
  async assertCanPresent(noteId: string, groupId: string, userId: string) {
    const note = await this.prisma.note.findUnique({
      where: { id: noteId },
      select: { ownerId: true, groupId: true },
    });

    if (!note) {
      throw new NotFoundException("Note not found");
    }
    if (note.ownerId !== userId) {
      throw new ForbiddenException("You can only show your own notes");
    }
    if (note.groupId !== groupId) {
      throw new BadRequestException("Share the note with this group first");
    }
  }

  private async getOwned(noteId: string, userId: string) {
    const note = await this.prisma.note.findUnique({ where: { id: noteId } });
    if (!note) {
      throw new NotFoundException("Note not found");
    }
    if (note.ownerId !== userId) {
      throw new ForbiddenException("Only the owner can change this note");
    }
    return note;
  }

  // lists show this (small); opening a note returns the full content
  private summarize(note: NoteWithOwner) {
    return {
      id: note.id,
      title: note.title,
      groupId: note.groupId,
      owner: note.owner,
      createdAt: note.createdAt,
      updatedAt: note.updatedAt,
    };
  }

  private serialize(note: NoteWithOwner) {
    return { ...this.summarize(note), content: note.content };
  }
}