import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { GroupsService } from "./groups.service";

// Runs BEFORE the upload is written to disk: only members of the group in the URL get through.
// Use it together with JwtAuthGuard, listed first: @UseGuards(JwtAuthGuard, GroupMemberGuard)
@Injectable()
export class GroupMemberGuard implements CanActivate {
  constructor(private readonly groups: GroupsService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    await this.groups.checkMember(request.params.id, request.user.id);
    return true;
  }
}