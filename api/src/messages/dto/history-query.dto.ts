import { Channel } from "@prisma/client";
import { Type } from "class-transformer";
import { IsEnum, IsInt, IsOptional, Max, Min } from "class-validator";

export class HistoryQueryDto {
  @IsOptional()
  @IsEnum(Channel)
  channel: Channel = Channel.CHAT;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50;
}