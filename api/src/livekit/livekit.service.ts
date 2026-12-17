import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AccessToken } from "livekit-server-sdk";
import { GroupsService } from "../groups/groups.service";

@Injectable()
export class LivekitService {
  constructor(
    private readonly config: ConfigService,
    private readonly groups: GroupsService,
  ) {}

  async createJoinToken(groupId: string, userId: string, userName: string) {
    await this.groups.checkMember(groupId, userId);

    const token = new AccessToken(
      this.config.getOrThrow<string>("LIVEKIT_API_KEY"),
      this.config.getOrThrow<string>("LIVEKIT_API_SECRET"),
      { identity: userId, name: userName, ttl: "2h" },
    );

    token.addGrant({
      room: groupId,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    return {
      token: await token.toJwt(),
      url: this.config.getOrThrow<string>("LIVEKIT_URL"),
    };
  }
}