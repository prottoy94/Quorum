import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { AgentModule } from "./agent/agent.module";
import { AuthModule } from "./auth/auth.module";
import { GroupsModule } from "./groups/groups.module";
import { LivekitModule } from "./livekit/livekit.module";
import { MaterialsModule } from "./materials/materials.module";
import { MessagesModule } from "./messages/messages.module";
import { NotesModule } from "./notes/notes.module";
import { PrismaModule } from "./prisma/prisma.module";
import { RoomModule } from "./room/room.module";
import { SessionsModule } from "./sessions/sessions.module";
import { StageModule } from "./stage/stage.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    GroupsModule,
    SessionsModule,
    MessagesModule,
    NotesModule,
    MaterialsModule,
    LivekitModule,
    AgentModule,
    StageModule,
    RoomModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}