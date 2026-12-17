import { Controller, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { LivekitService } from "./livekit.service";

@ApiTags("livekit")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class LivekitController {
  constructor(private readonly livekit: LivekitService) {}

  @Post("groups/:id/livekit-token")
  @HttpCode(200)
  createToken(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.livekit.createJoinToken(id, user.id, user.name);
  }
}