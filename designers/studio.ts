import { AppConnection } from '../src/client/apps/app-connection';
import type { AppPlan, AppSheet, Doing } from '../src/shared/blueprint/changes';
import { type Designer, isUnfinished, type Profile, type Progress } from '../src/shared/mix/designers';
import type { Ask } from './claude';
import { designApp, type Problems, repairParts } from './design';
import type { Asked, Measurer } from './measure';
import { mentionsOwner } from './owner';
import { planApp, type Sample } from './plan';
import { castTeam } from './team';

type Member = { designer: Designer; progress: Progress; problem: string | null; sheet: AppSheet | null; lastTold: number };
type Took = { plan: number; designs: number; all: number };
type Project = { request: string; link: string; name: string | null; connection: AppConnection; members: Member[]; stop: AbortController; problem: string | null; cost: number; took: Partial<Took> };
export type Measure = Pick<Measurer, 'tryPlan' | 'checkPart' | 'close'>;

export type StudioState = {
  site: string;
  /** True while a team is being found, or anyone is at work. */
  isBusy: boolean;
  project: {
    request: string; link: string; name: string | null; isPlanning: boolean; problem: string | null; cost: number; took: Partial<Took>;
    designers: { id: string; name: string; style: string; progress: Progress; problem: string | null }[];
  } | null;
};

/** Something the person at the screen can act on, so it's shown to them as written. */
export class Problem extends Error {}

/** How often everyone watching gets the latest writing. */
const TELL_EVERY_MS = 250;
const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');

/** Runs one team at a time on this computer and puts its work on a real Sevenquill page. */
export class Studio {
  private project: Project | null = null;
  private isCasting = false;

  constructor(private readonly site: string, private readonly ask: Ask, private readonly email: string, private readonly measure: Measure) {}

  state = (): StudioState => {
    const { project } = this;
    return {
      site: this.site, isBusy: this.isBusy(),
      project: project && {
        request: project.request, link: project.link, name: project.name, isPlanning: !project.name && !project.problem, problem: project.problem, cost: project.cost, took: project.took,
        designers: project.members.map(({ designer: { id, name, style }, progress, problem }) => ({ id, name, style, progress, problem })),
      },
    };
  };

  private isBusy = () => this.isCasting || !!this.project?.members.some(({ progress }) => isUnfinished(progress));

  /** Finds a whole team, or with `existing`, one more designer who differs from them and from the one turned down. */
  async cast(request: string, count: number, existing: Profile[], turnedDown: Profile | null, signal: AbortSignal): Promise<Profile[]> {
    this.refuseIfBusy();
    this.isCasting = true;
    try {
      return await castTeam({ ask: this.ask, request, count, existing, turnedDown, email: this.email, signal });
    } finally {
      this.isCasting = false;
    }
  }

  /** Makes the page and puts the team on it, then lets them work in the background. Returns the page's link. */
  async build(request: string, team: Profile[]): Promise<string> {
    this.refuseIfBusy();
    this.isCasting = true;
    try {
      const { pageId, teamKey } = await this.createPage();
      const connection = new AppConnection({
        socketAddress: `${this.site.replace(/^http/, 'ws')}/api/apps/${pageId}/socket`, teamKey,
        onRefused: reason => console.error(`The page refused something: ${reason}`),
      });
      connection.start();
      const { designers } = await connection.register(request, team).catch(error => { connection.stop(); throw error; });
      this.project?.connection.stop();
      this.project = {
        request, link: `${this.site}/a/${pageId}`, name: null, connection, stop: new AbortController(), problem: null, cost: 0, took: {},
        members: designers.map(designer => ({ designer, progress: 'waiting', problem: null, sheet: null, lastTold: 0 })),
      };
      void this.run(this.project);
      return this.project.link;
    } finally {
      this.isCasting = false;
    }
  }

  stop() {
    this.project?.stop.abort();
  }

  async close() {
    this.stop();
    this.project?.connection.stop();
    await this.measure.close();
  }

  private refuseIfBusy() {
    if (this.isBusy()) throw new Problem('Designers are already working. Wait for them to finish, or stop them.');
  }

  private async createPage(): Promise<{ pageId: string; teamKey: string }> {
    const response = await fetch(`${this.site}/api/apps`, { method: 'POST' }).catch(() => null);
    const page = (await response?.json().catch(() => null)) as { pageId?: string; teamKey?: string; reason?: string } | null | undefined;
    if (page?.pageId && page.teamKey) return { pageId: page.pageId, teamKey: page.teamKey };
    throw new Problem(page?.reason ?? `Sevenquill isn’t answering at ${this.site}. Start it with “npm run dev”, then try again.`);
  }

  private report({ connection }: Project, member: Member, progress: Progress, problem: string | null = null) {
    Object.assign(member, { progress, problem });
    connection.setProgress(member.designer.id, progress);
  }

  private async run(project: Project) {
    const { members, connection, stop: { signal } } = project;
    const began = Date.now();
    const seconds = () => Math.round((Date.now() - began) / 1000);
    try {
      const { plan, sample } = await this.makePlan(project);
      project.took.plan = seconds();
      await Promise.all(members.map(member => this.design(project, member, plan, sample)));
      project.took.designs = seconds();
      const drawn = members.filter(({ progress }) => progress === 'checking');
      await Promise.all(drawn.map(member => this.check(project, member, drawn, plan, sample)));
      await connection.settled();
    } catch (error) {
      project.problem = signal.aborted ? 'Stopped.' : messageOf(error);
      for (const member of members) if (isUnfinished(member.progress)) this.report(project, member, member.progress === 'checking' ? 'unchecked' : 'stopped', project.problem);
    }
    project.took.all = seconds();
  }

  private async makePlan(project: Project): Promise<{ plan: AppPlan; sample: Sample }> {
    const { request, connection, stop: { signal } } = project;
    let lastTold = 0;
    const onWriting = (text: string) => {
      if (Date.now() - lastTold < TELL_EVERY_MS || mentionsOwner(text, this.email, request)) return;
      lastTold = Date.now();
      connection.tell({ designer: null, step: 'planning', part: null, text });
    };
    const { plan, sample, cost } = await planApp({ ask: this.ask, request, email: this.email, tryPlan: this.tryPlan, onWriting, signal });
    signal.throwIfAborted();
    project.cost += cost;
    project.name = plan.blueprint.name;
    await connection.setPlan(plan);
    return { plan, sample };
  }

  /** With no hidden browser there's nowhere safe to try a program. Then nothing is tried or measured, and every design says it wasn't checked. */
  private readonly tryPlan = (plan: AppPlan): ReturnType<Measure['tryPlan']> => this.measure.tryPlan(plan).catch((error: unknown) => {
    console.warn(`Designs can’t be checked: ${messageOf(error).split('\n')[0]}`);
    return { ok: true as const, value: '' };
  });

  /** Passes on what a designer is writing, but not more often than anyone could read. */
  private tell({ connection }: Project, member: Member, doing: Omit<Doing, 'designer'>) {
    if (Date.now() - member.lastTold < TELL_EVERY_MS) return;
    member.lastTold = Date.now();
    connection.tell({ designer: member.designer.id, ...doing });
  }

  /** One designer failing never affects the others. */
  private async design(project: Project, member: Member, plan: AppPlan, sample: Sample) {
    const { request, connection, stop: { signal } } = project;
    this.report(project, member, 'working');
    try {
      const { sheet, cost } = await designApp({
        ask: this.ask, designer: member.designer, request, email: this.email, plan, sample, signal,
        onDraft: draft => connection.submit(member.designer.id, draft),
        onWriting: (part, text) => this.tell(project, member, { step: 'drawing', part, text }),
        onRefused: (name, reasons) => console.log(`${member.designer.name}’s ${name} broke the rules: ${reasons.join('. ')}`),
      });
      project.cost += cost;
      member.sheet = sheet;
      this.report(project, member, 'checking');
    } catch (error) {
      this.report(project, member, 'stopped', messageOf(error));
    }
  }

  /** Measures every part in every look it could be mixed into. Parts with problems go back to their designer once, and the better version is kept. */
  private async check(project: Project, member: Member, drawn: Member[], plan: AppPlan, sample: Sample) {
    const { request, connection, stop: { signal } } = project;
    const { designer } = member, sheet = member.sheet!;
    const looks = [sheet.look!, ...drawn.filter(other => other !== member).map(other => other.sheet!.look!)];
    const measure = async (parts: Record<string, string>): Promise<Problems> => Object.fromEntries((await Promise.all(Object.entries(parts).map(async ([id, html]) => {
      const asked: Asked = { plan, part: plan.blueprint.parts.find(part => part.id === id)!, html, looks, signal };
      this.tell(project, member, { step: 'checking', part: id, text: '' });
      const problems = await this.measure.checkPart(asked);
      this.tell(project, member, { step: 'checking', part: id, text: '' });
      return [id, problems] as const;
    }))));
    const withProblems = (all: Problems) => Object.fromEntries(Object.entries(all).filter(([, problems]) => problems.length));
    try {
      let left = withProblems(await measure(sheet.parts));
      for (const [id, problems] of Object.entries(left)) console.log(`${designer.name}’s ${id} needs a repair: ${problems.join('. ')}`);
      if (Object.keys(left).length) {
        const writing = (part: string, text: string) => this.tell(project, member, { step: 'fixing', part, text });
        writing(Object.keys(left)[0]!, '');
        const { parts, cost } = await repairParts({ ask: this.ask, designer, request, email: this.email, plan, sample, sheet, problems: left, onWriting: writing, signal });
        project.cost += cost;
        const after = await measure(parts);
        for (const [id, problems] of Object.entries(after)) {
          if (problems.length >= left[id]!.length) continue;
          sheet.parts[id] = parts[id]!;
          left[id] = problems;
          connection.submit(designer.id, { type: 'part', part: id, html: parts[id]! });
        }
        left = withProblems(left);
      }
      const names = Object.keys(left).map(id => plan.blueprint.parts.find(part => part.id === id)!.title);
      this.report(project, member, names.length ? 'flawed' : 'done', names.length ? `Still not right: ${names.join(', ')}. For example: ${Object.values(left)[0]![0]}` : null);
    } catch (error) {
      this.report(project, member, 'unchecked', messageOf(error).split('\n')[0]!.slice(0, 200));
    }
  }
}
