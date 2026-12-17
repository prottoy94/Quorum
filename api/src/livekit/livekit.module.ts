import { Module } from "@nestjs/common";
import { GroupsModule } from "../groups/groups.module";
import { LivekitController } from "./livekit.controller";
import { LivekitService } from "./livekit.service";

@Module({
  imports: [GroupsModule],
  controllers: [LivekitController],
  providers: [LivekitService],
})
export class LivekitModule {}