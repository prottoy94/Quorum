import { Module } from "@nestjs/common";
import { GroupsModule } from "../groups/groups.module";
import { StageModule } from "../stage/stage.module";
import { NotesController } from "./notes.controller";
import { NotesService } from "./notes.service";

@Module({
  imports: [GroupsModule, StageModule],
  controllers: [NotesController],
  providers: [NotesService],
  exports: [NotesService],
})
export class NotesModule {}