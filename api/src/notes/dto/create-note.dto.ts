import { IsObject, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";

export class CreateNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsObject()
  content?: Record<string, unknown>;

  @IsOptional()
  @IsUUID()
  groupId?: string;
}