import { Transform } from "class-transformer";
import { IsIn, IsObject, IsString, IsUUID, MaxLength, MinLength } from "class-validator";
import { STAGE_TYPES } from "../../stage/stage.service";

export class GroupRoomDto {
  @IsUUID()
  groupId!: string;
}

export class ChatSendDto {
  @IsUUID()
  groupId!: string;

  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  content!: string;
}

export class StageShowDto {
  @IsUUID()
  groupId!: string;

  @IsIn([...STAGE_TYPES])
  type!: string;

  @IsString()
  @MaxLength(100)
  itemId!: string;
}

export class NoteLiveDto {
  @IsUUID()
  groupId!: string;

  @IsUUID()
  noteId!: string;

  @IsObject()
  content!: Record<string, unknown>;
}