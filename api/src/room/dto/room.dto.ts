import { Transform } from "class-transformer";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { STAGE_TYPES } from "../../stage/stage.service";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class GroupRoomDto {
  @IsUUID()
  groupId!: string;
}

export class ChatSendDto {
  @IsUUID()
  groupId!: string;

  @Transform(trim)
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

export class MaterialPageDto {
  @IsUUID()
  groupId!: string;

  @IsInt()
  @Min(1)
  @Max(10000)
  page!: number;
}

export class AgentToggleDto {
  @IsUUID()
  groupId!: string;

  @IsBoolean()
  enabled!: boolean;
}

export class AgentAskDto {
  @IsUUID()
  groupId!: string;

  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  question!: string;

  // a specific file; if empty, the file on the main screen (if any) is used
  @IsOptional()
  @IsUUID()
  materialId?: string;

  // true = ask without any file, even if one is on the main screen
  @IsOptional()
  @IsBoolean()
  withoutMaterial?: boolean;
}