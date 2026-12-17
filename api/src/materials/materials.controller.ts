import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { createReadStream } from "node:fs";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { GroupMemberGuard } from "../groups/group-member.guard";
import { uploadOptions } from "./material-files";
import { MaterialsService } from "./materials.service";

@ApiTags("materials")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class MaterialsController {
  constructor(private readonly materials: MaterialsService) {}

  // GroupMemberGuard runs BEFORE the upload, so strangers can't write files to our disk
  @Post("groups/:id/materials")
  @UseGuards(GroupMemberGuard)
  @UseInterceptors(FileInterceptor("file", uploadOptions))
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: { type: "object", properties: { file: { type: "string", format: "binary" } } },
  })
  upload(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file) {
      throw new BadRequestException('Send the file in a form field named "file"');
    }
    return this.materials.create(id, user.id, file);
  }

  @Get("groups/:id/materials")
  findAll(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.materials.findAll(id, user.id);
  }

  @Get("materials/:id/file")
  async download(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { material, fullPath } = await this.materials.openFile(id, user.id);

    res.set({
      "Content-Type": material.mimeType,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(material.fileName)}`,
      "X-Content-Type-Options": "nosniff",
    });

    return new StreamableFile(createReadStream(fullPath));
  }

  @Delete("materials/:id")
  remove(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.materials.remove(id, user.id);
  }
}