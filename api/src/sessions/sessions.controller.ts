import { Controller, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { SessionsService } from "./sessions.service";

@ApiTags("sessions")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  @Post("groups/:id/sessions/start")
  @HttpCode(200)
  start(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.sessions.start(id, user.id);
  }

  @Post("sessions/:id/end")
  @HttpCode(200)
  end(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.sessions.end(id, user.id);
  }
}