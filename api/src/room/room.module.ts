import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { GroupsModule } from "../groups/groups.module";
import { MessagesModule } from "../messages/messages.module";
import { NotesModule } from "../notes/notes.module";
import { SessionsModule } from "../sessions/sessions.module";
import { StageModule } from "../stage/stage.module";
import { PresenceService } from "./presence.service";
import { RoomGateway } from "./room.gateway";

@Module({
  imports: [AuthModule, GroupsModule, SessionsModule, MessagesModule, NotesModule, StageModule],
  providers: [RoomGateway, PresenceService],
})
export class RoomModule {}