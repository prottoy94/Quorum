import { IsObject, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";

export class UpdateNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @IsObject()
  content?: Record<string, unknown>;

  // a group id = share with that group, null = make private again
  @IsOptional()
  @IsUUID()
  groupId?: string | null;
}