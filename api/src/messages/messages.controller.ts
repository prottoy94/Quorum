import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { HistoryQueryDto } from "./dto/history-query.dto";
import { MessagesService } from "./messages.service";

@ApiTags("messages")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("groups")
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get(":id/messages")
  history(
    @Param("id", ParseUUIDPipe) id: string,
    @Query() query: HistoryQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messages.history(id, user.id, query.channel, query.limit);
  }
}