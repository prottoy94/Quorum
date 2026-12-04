import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from "@nestjs/common";
import { WsException } from "@nestjs/websockets";
import { Socket } from "socket.io";

@Catch()
export class WsErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(WsErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const client = host.switchToWs().getClient<Socket>();
    client.emit("error", { message: this.readMessage(exception) });
  }

  private readMessage(exception: unknown): string {
    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      const detail =
        typeof response === "object" ? (response as { message?: string | string[] }).message : response;

      if (Array.isArray(detail)) {
        return detail.join(", ");
      }
      return detail ?? exception.message;
    }

    if (exception instanceof WsException) {
      const error = exception.getError();
      return typeof error === "string" ? error : exception.message;
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    return "Something went wrong";
  }
}