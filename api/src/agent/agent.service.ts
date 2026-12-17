import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

const TIMEOUT_MS = 120_000;

export interface AgentMaterial {
  material_id: string;
  file_name: string;
  file_path: string;
}

export interface AgentRequest {
  thread_id: string;
  group_id: string;
  user_name: string;
  message: string;
  materials: AgentMaterial[];
}

export type AgentEvent =
  | { type: "token"; content: string }
  | { type: "done"; answer: string; toolSteps: string[] }
  | { type: "error"; message: string };

@Injectable()
export class AgentService {
  private readonly agentUrl: string;
  private readonly provider: string;

  // groups whose agent is answering right now (one answer at a time per group)
  private readonly busy = new Set<string>();

  constructor(config: ConfigService) {
    this.agentUrl = config.get<string>("AGENT_URL") ?? "http://127.0.0.1:8000";
    this.provider = config.get<string>("AGENT_PROVIDER") ?? "groq";
  }

  isBusy(groupId: string) {
    return this.busy.has(groupId);
  }

  // true = you may start; false = someone else's question is still being answered
  tryStart(groupId: string) {
    if (this.busy.has(groupId)) {
      return false;
    }
    this.busy.add(groupId);
    return true;
  }

  finish(groupId: string) {
    this.busy.delete(groupId);
  }

  // Calls the Python agent and yields its answer piece by piece. Never throws:
  // every problem becomes an { type: "error" } event with a friendly message.
  async *askStream(request: AgentRequest): AsyncGenerator<AgentEvent> {
    let response: Response;

    try {
      response = await fetch(`${this.agentUrl}/chat/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ ...request, provider: this.provider }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      yield { type: "error", message: this.friendlyError(error) };
      return;
    }

    if (!response.ok || !response.body) {
      yield { type: "error", message: `The Study Agent answered with an error (${response.status}).` };
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finished = false;

    try {
      while (!finished) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });

        let newline = buffer.indexOf("\n");
        while (newline >= 0 && !finished) {
          const line = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 1);

          const event = this.parseLine(line);
          if (event) {
            yield event;
            finished = event.type !== "token";
          }
          newline = buffer.indexOf("\n");
        }
      }

      // the last line may arrive without a trailing newline
      if (!finished) {
        const event = this.parseLine(buffer);
        if (event) {
          yield event;
          finished = event.type !== "token";
        }
      }
    } catch (error) {
      yield { type: "error", message: this.friendlyError(error) };
      return;
    } finally {
      reader.cancel().catch(() => undefined);
    }

    if (!finished) {
      yield { type: "error", message: "The Study Agent stopped before finishing its answer." };
    }
  }

  private parseLine(rawLine: string): AgentEvent | null {
    const line = rawLine.trim();
    if (!line.startsWith("data:")) {
      return null;
    }

    const raw = line.slice(5).trim();
    if (!raw) {
      return null;
    }

    try {
      const data = JSON.parse(raw) as {
        type?: string;
        content?: string;
        answer?: string;
        tool_steps?: string[];
        message?: string;
      };

      if (data.type === "token" && typeof data.content === "string") {
        return { type: "token", content: data.content };
      }
      if (data.type === "done") {
        return { type: "done", answer: data.answer ?? "", toolSteps: data.tool_steps ?? [] };
      }
      if (data.type === "error") {
        return { type: "error", message: data.message ?? "The Study Agent reported an error." };
      }
    } catch {
      // a broken line is skipped; the stream carries on
    }

    return null;
  }

  private friendlyError(error: unknown) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      return "The Study Agent took too long to answer (more than 2 minutes). Try a shorter question.";
    }
    return "The Study Agent is not reachable right now. Ask the person running it to start it.";
  }
}