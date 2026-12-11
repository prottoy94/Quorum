import { Module } from "@nestjs/common";
import { GroupsModule } from "../groups/groups.module";
import { StageModule } from "../stage/stage.module";
import { MaterialsController } from "./materials.controller";
import { MaterialsService } from "./materials.service";

@Module({
  imports: [GroupsModule, StageModule],
  controllers: [MaterialsController],
  providers: [MaterialsService],
  exports: [MaterialsService],
})
export class MaterialsModule {}