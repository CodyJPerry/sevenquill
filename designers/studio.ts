import { DesignConnection } from '../src/client/design/connection';
import type { Designer, Progress } from '../src/shared/mix/designers';
import { designerSheets } from '../src/shared/mix/sheet';
import { buildSheet, changeSheet } from './build';
import type { Ask } from './claude';
import { type Candidate, castTeam, dealLayouts, type Layouts } from './team';

/** More at once would be faster, but it can run into the plan's own limits. */
const AT_ONCE = 6;

type Member = { designer: Designer; look: Candidate['look']; layouts: Layouts; progress: Progress; problem: string | null };
type Project = { request: string; link: string; connection: DesignConnection; members: Member[]; stop: AbortController };

export type StudioState = {
  site: string;
  /** True while a team is being found, or designers are at work. */
  isBusy: boolean;
  project: { request: string; link: string; designers: { id: string; name: string; style: string; progress: Progress; problem: string | null }[] } | null;
};

/** Something the person at the screen can act on, so it's shown to them as written. */
export class Problem extends Error {}

/** Runs one team at a time on this computer and puts its work on a real Sevenquill page. */
export class Studio {
  private project: Project | null = null;
  private isCasting = false;

  constructor(private readonly site: string, private readonly ask: Ask, private readonly email: string) {}

  state = (): StudioState => ({
    site: this.site,
    isBusy: this.isBusy(),
    project: this.project && {
      request: this.project.request, link: this.project.link,
      designers: this.project.members.map(({ designer: { id, name, style }, progress, problem }) => ({ id, name, style, progress, problem })),
    },
  });

  private isBusy = () => this.isCasting || !!this.project?.members.some(({ progress }) => progress === 'waiting' || progress === 'working');

  /** Finds a whole team, or with `existing`, one more designer who differs from them and from the one turned down. */
  async cast(request: string, count: number, existing: Candidate[], turnedDown: Candidate | null, signal: AbortSignal): Promise<Candidate[]> {
    this.refuseIfBusy();
    this.isCasting = true;
    try {
      return await castTeam({ ask: this.ask, request, count, existing, turnedDown, email: this.email, signal });
    } finally {
      this.isCasting = false;
    }
  }

  /** Makes the page and puts the team on it, then lets them work in the background. Returns the page's link. */
  async build(request: string, team: Candidate[]): Promise<string> {
    this.refuseIfBusy();
    this.isCasting = true;
    try {
      const { pageId, teamKey } = await this.createPage();
      const connection = new DesignConnection({
        socketAddress: `${this.site.replace(/^http/, 'ws')}/api/designs/${pageId}/socket`, teamKey,
        onRefused: reason => console.error(`The page refused a change: ${reason}`),
      });
      connection.start();
      const { designers } = await connection.register(request, team).catch(error => { connection.stop(); throw error; });
      const layouts = dealLayouts(team.length);
      this.project?.connection.stop();
      this.project = {
        request, link: `${this.site}/d/${pageId}`, connection, stop: new AbortController(),
        members: designers.map((designer, i) => ({ designer, look: team[i]!.look, layouts: layouts[i]!, progress: 'waiting', problem: null })),
      };
      void this.runAll(this.project);
      return this.project.link;
    } finally {
      this.isCasting = false;
    }
  }

  /** Asks one designer for a change. It becomes a newer version on their own sheet, and nobody's page changes by itself. */
  change(designerId: string, wish: string) {
    const { project } = this;
    const member = project?.members.find(({ designer }) => designer.id === designerId);
    if (!project || !member) throw new Problem('That designer isn’t on this team.');
    if (member.progress === 'waiting' || member.progress === 'working') throw new Problem(`${member.designer.name} is still working.`);
    if (project.members.filter(({ progress }) => progress === 'working').length >= AT_ONCE) throw new Problem('Six designers are working already. Wait for one to finish.');
    if (project.stop.signal.aborted) project.stop = new AbortController();
    const { request, connection, stop: { signal } } = project;
    const sheet = designerSheets(connection.getState().changes)[designerId] ?? { look: member.look, blocks: [] };
    void this.work(project, member, () => changeSheet({
      ask: this.ask, designer: member.designer, request, email: this.email, sheet, wish, signal,
      onDraft: draft => connection.submit(designerId, draft),
    }));
  }

  stop() {
    this.project?.stop.abort();
  }

  close() {
    this.stop();
    this.project?.connection.stop();
  }

  private refuseIfBusy() {
    if (this.isBusy()) throw new Problem('Designers are already working. Wait for them to finish, or stop them.');
  }

  private async createPage(): Promise<{ pageId: string; teamKey: string }> {
    const response = await fetch(`${this.site}/api/designs`, { method: 'POST' }).catch(() => null);
    const page = (await response?.json().catch(() => null)) as { pageId?: string; teamKey?: string; reason?: string } | null | undefined;
    if (page?.pageId && page.teamKey) return { pageId: page.pageId, teamKey: page.teamKey };
    throw new Problem(page?.reason ?? `Sevenquill isn’t answering at ${this.site}. Start it with “npm run dev”, then try again.`);
  }

  private async runAll(project: Project) {
    const { request, connection, stop: { signal } } = project;
    const waiting = [...project.members];
    const takeTurns = async () => {
      for (let member = waiting.shift(); member; member = waiting.shift()) {
        const { designer, layouts, look } = member;
        const onDraft = (draft: Parameters<DesignConnection['submit']>[1]) => connection.submit(designer.id, draft);
        await this.work(project, member, async () => {
          if (signal.aborted) throw new Error('Stopped.');
          onDraft({ type: 'look', look });
          await buildSheet({ ask: this.ask, designer, request, email: this.email, layouts, onDraft, signal });
        });
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, takeTurns));
  }

  /** One designer failing never affects the others. */
  private async work({ connection }: Project, member: Member, job: () => Promise<void>) {
    const report = (progress: Progress, problem: string | null = null) => {
      Object.assign(member, { progress, problem });
      connection.setProgress(member.designer.id, progress);
    };
    report('working');
    try {
      await job();
      report('done');
    } catch (error) {
      report('stopped', error instanceof Error ? error.message : 'Something went wrong.');
    }
  }
}
