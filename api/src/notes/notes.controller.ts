import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CreateNoteDto } from "./dto/create-note.dto";
import { UpdateNoteDto } from "./dto/update-note.dto";
import { NotesService } from "./notes.service";

@ApiTags("notes")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Post("notes")
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateNoteDto) {
    return this.notes.create(user.id, dto);
  }

  // must stay ABOVE "notes/:id", otherwise "mine" would be read as an id
  @Get("notes/mine")
  findMine(@CurrentUser() user: AuthUser) {
    return this.notes.findMine(user.id);
  }

  @Get("groups/:id/notes")
  findShared(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.notes.findShared(id, user.id);
  }

  @Get("notes/:id")
  findOne(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.notes.findOne(id, user.id);
  }

  @Patch("notes/:id")
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateNoteDto,
  ) {
    return this.notes.update(id, user.id, dto);
  }

  @Delete("notes/:id")
  remove(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.notes.remove(id, user.id);
  }
}