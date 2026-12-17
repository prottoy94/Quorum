import { Injectable } from "@nestjs/common";
import { Subject } from "rxjs";

export const STAGE_TYPES = ["note", "material", "screen"] as const;
export type StageType = (typeof STAGE_TYPES)[number];

export interface Stage {
  type: StageType;
  itemId: string;
  page?: number; // only for files: the page the presenter is on
  sharedBy: { userId: string; name: string };
}

export interface StageChange {
  groupId: string;
  stage: Stage | null;
}

@Injectable()
export class StageService {
  private readonly stages = new Map<string, Stage>();
  private readonly changesSubject = new Subject<StageChange>();

  // anyone can listen here; the socket gateway turns changes into live events
  readonly changes$ = this.changesSubject.asObservable();

  get(groupId: string): Stage | null {
    return this.stages.get(groupId) ?? null;
  }

  show(groupId: string, stage: Stage) {
    this.stages.set(groupId, stage);
    this.changesSubject.next({ groupId, stage });
  }

  // remembers the presenter's page for late joiners (no event: the gateway sends material:page)
  setPage(groupId: string, page: number) {
    const stage = this.stages.get(groupId);
    if (stage) {
      stage.page = page;
    }
  }

  clear(groupId: string) {
    if (this.stages.delete(groupId)) {
      this.changesSubject.next({ groupId, stage: null });
    }
  }

  // used when a note or file is deleted (or a note un-shared) while it is on screen
  clearIfItem(itemId: string) {
    for (const [groupId, stage] of [...this.stages]) {
      if (stage.itemId === itemId) {
        this.clear(groupId);
      }
    }
  }
}