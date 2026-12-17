import { Module } from "@nestjs/common";
import { GroupsModule } from "../groups/groups.module";
import { StageModule } from "../stage/stage.module";
import { SessionsController } from "./sessions.controller";
import { SessionsService } from "./sessions.service";

@Module({
  imports: [GroupsModule, StageModule],
  controllers: [SessionsController],
  providers: [SessionsService],
  exports: [SessionsService],
})
export class SessionsModule {}