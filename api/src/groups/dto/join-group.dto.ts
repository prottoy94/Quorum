import { Transform } from "class-transformer";
import { IsString, Length } from "class-validator";

export class JoinGroupDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toUpperCase() : value))
  @IsString()
  @Length(6, 6)
  inviteCode!: string;
}