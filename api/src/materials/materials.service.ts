import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { MemberRole, Prisma } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";
import { GroupsService } from "../groups/groups.service";
import { PrismaService } from "../prisma/prisma.service";
import { StageService } from "../stage/stage.service";
import { ALLOWED_FILE_TYPES, cleanFileName, getUploadsDir } from "./material-files";

const withUploader = { uploadedBy: { select: { id: true, name: true } } } satisfies Prisma.MaterialInclude;
type MaterialWithUploader = Prisma.MaterialGetPayload<{ include: typeof withUploader }>;

@Injectable()
export class MaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly groups: GroupsService,
    private readonly stage: StageService,
  ) {}

  // The file is already on disk (multer saved it as <id>.<ext>); now we record it
  async create(groupId: string, userId: string, file: Express.Multer.File) {
    const id = path.parse(file.filename).name;
    const extension = path.extname(file.filename).toLowerCase();

    try {
      const material = await this.prisma.material.create({
        data: {
          id,
          groupId,
          uploadedById: userId,
          fileName: cleanFileName(file.originalname),
          filePath: file.filename, // relative to the uploads folder
          mimeType: ALLOWED_FILE_TYPES[extension],
          size: file.size,
        },
        include: withUploader,
      });

      return this.serialize(material);
    } catch (error) {
      await fs.promises.unlink(file.path).catch(() => undefined);
      throw error;
    }
  }

  async findAll(groupId: string, userId: string) {
    await this.groups.checkMember(groupId, userId);

    const materials = await this.prisma.material.findMany({
      where: { groupId },
      orderBy: { createdAt: "desc" },
      include: withUploader,
    });

    return materials.map((material) => this.serialize(material));
  }

  async openFile(materialId: string, userId: string) {
    const material = await this.getOrThrow(materialId);
    await this.groups.checkMember(material.groupId, userId);

    const fullPath = path.join(getUploadsDir(), material.filePath);
    if (!fs.existsSync(fullPath)) {
      throw new NotFoundException("The file is missing on the server");
    }

    return { material, fullPath };
  }

  async remove(materialId: string, userId: string) {
    const material = await this.getOrThrow(materialId);
    const membership = await this.groups.checkMember(material.groupId, userId);

    if (material.uploadedById !== userId && membership.role !== MemberRole.OWNER) {
      throw new ForbiddenException("Only the uploader or the group owner can delete this file");
    }

    await this.prisma.material.delete({ where: { id: materialId } });
    await fs.promises.unlink(path.join(getUploadsDir(), material.filePath)).catch(() => undefined);
    this.stage.clearIfItem(materialId);

    return { message: "File deleted" };
  }

  // Used by the gateway before a file goes on the main screen
  async assertInGroup(materialId: string, groupId: string) {
    const material = await this.prisma.material.findFirst({ where: { id: materialId, groupId } });
    if (!material) {
      throw new NotFoundException("File not found in this group");
    }
  }

  // The shape the Python agent expects (section 7 of the plan)
  async getForAgent(materialId: string, groupId: string) {
    const material = await this.prisma.material.findFirst({ where: { id: materialId, groupId } });
    if (!material) {
      throw new NotFoundException("File not found in this group");
    }

    return {
      material_id: material.id,
      file_name: material.fileName,
      file_path: path.join(getUploadsDir(), material.filePath),
    };
  }

  private async getOrThrow(materialId: string) {
    const material = await this.prisma.material.findUnique({ where: { id: materialId } });
    if (!material) {
      throw new NotFoundException("File not found");
    }
    return material;
  }

  private serialize(material: MaterialWithUploader) {
    return {
      id: material.id,
      groupId: material.groupId,
      fileName: material.fileName,
      mimeType: material.mimeType,
      size: material.size,
      createdAt: material.createdAt,
      uploadedBy: material.uploadedBy,
    };
  }
}