import { prisma } from "@careeros/db";
import {
  applyImportInput,
  normalizeCompany,
  normalizeSkill,
  sectionCandidate,
  mergeItems,
  toNewItems,
  toExistingItems,
  type SectionKind,
  type MergeItem,
} from "@careeros/shared";
import { handler, ok, requireUser, toDate, ApiError } from "@/lib/api";

// 各分栏对应的 Prisma 表名
const SECTION_TABLE: Record<SectionKind, "careerExperience" | "project" | "achievement" | "education" | "honor"> = {
  work: "careerExperience",
  project: "project",
  achievement: "achievement",
  education: "education",
  honor: "honor",
};
// 是否带软删除字段（用于 where 过滤）
const HAS_SOFT_DELETE: Record<SectionKind, boolean> = {
  work: true,
  project: true,
  achievement: false,
  education: false,
  honor: false,
};

// 各分栏表的最小 delegate 形状（Prisma 各表 delegate 类型不同，这里按动态表名统一调用）
type SectionDelegate = {
  findMany(args: unknown): Promise<Record<string, unknown>[]>;
  findUnique(args: unknown): Promise<Record<string, unknown> | null>;
  create(args: unknown): Promise<{ id: string }>;
  update(args: unknown): Promise<{ id: string }>;
};
type ApplyItem = Record<string, unknown> & { mergeIntoId?: string | null; forceCreate?: boolean };

// 合并到已有记录时，只写有值的字段，避免把库里已有的 GPA / 学院 / 证据 / 描述等清空
function dropEmpty(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === null || v === undefined) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    if (typeof v === "string" && v.trim() === "") continue;
    out[k] = v;
  }
  return out;
}

// 复核页对空可选字段会发 null（如 education.faculty、achievement.evidence 恒为 null），
// 而 applyImportInput 的标量可选字段用 z.string().optional() 不接受 null。
// 服务端写库路径（toData）本身对 null 安全（统一 ?? null），这里在 parse 前把 null 归一成 undefined，
// 既兼容旧版前端，也防御其它调用方误传 null。
function nullsToUndefined(v: unknown): unknown {
  if (v === null) return undefined;
  if (Array.isArray(v)) return v.map(nullsToUndefined);
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) out[k] = nullsToUndefined(val);
    return out;
  }
  return v;
}

// 确认页提交：把用户勾选/修正后的实体集事务写入职业库（ADR-005：解析结果必须人工确认后入库）
export const POST = handler(async (req, { params }) => {
  const { userId } = await requireUser();
  const { id } = await params;

  const imp = await prisma.resumeImport.findFirst({ where: { id, userId } });
  if (!imp) throw new ApiError(404, "not_found", "导入记录不存在");
  if (imp.status !== "review") {
    throw new ApiError(409, "invalid_status", `当前状态为 ${imp.status}，只有 review 状态可入库`);
  }

  const json = await req
    .json()
    .catch(() => {
      throw new ApiError(400, "invalid_json", "请求体不是合法 JSON");
    });
  const parsed = applyImportInput.safeParse(nullsToUndefined(json));
  if (!parsed.success) {
    throw new ApiError(400, "validation_error", "参数校验失败", parsed.error.flatten());
  }
  const input = parsed.data;

  const counts = await prisma.$transaction(async (tx) => {
    // 先抢占这条导入记录：并发 / 双击提交时，第二个请求会在这里等锁，
    // 等第一个提交后看到状态已不是 review，直接 409，不会重复入库。
    const claim = await tx.resumeImport.updateMany({
      where: { id, userId, status: "review" },
      data: { status: "applied" },
    });
    if (claim.count === 0) {
      throw new ApiError(409, "invalid_status", "这份导入已经入库，或正在入库");
    }

    const table = (kind: SectionKind) => (tx as unknown as Record<string, SectionDelegate>)[SECTION_TABLE[kind]];
    const companyToExperienceId = new Map<string, string>();

    const whereUserId = (kind: SectionKind) => ({
      userId,
      ...(HAS_SOFT_DELETE[kind] ? { deletedAt: null } : {}),
    });

    // 预载各分栏已有 id 集合，用于 mergeIntoId 越权校验
    const ownedIds: Record<SectionKind, Set<string>> = {
      work: new Set((await tx.careerExperience.findMany({ where: whereUserId("work"), select: { id: true } })).map((r) => r.id)),
      project: new Set((await tx.project.findMany({ where: whereUserId("project"), select: { id: true } })).map((r) => r.id)),
      achievement: new Set((await tx.achievement.findMany({ where: whereUserId("achievement"), select: { id: true } })).map((r) => r.id)),
      education: new Set((await tx.education.findMany({ where: whereUserId("education"), select: { id: true } })).map((r) => r.id)),
      honor: new Set((await tx.honor.findMany({ where: whereUserId("honor"), select: { id: true } })).map((r) => r.id)),
    };

    const resolveExperienceId = async (belongsToCompany?: string | null): Promise<string | null> => {
      if (!belongsToCompany) return null;
      const norm = normalizeCompany(belongsToCompany);
      return (
        companyToExperienceId.get(norm) ??
        (await tx.careerExperience.findFirst({ where: { userId, companyNorm: norm, deletedAt: null }, select: { id: true } }))?.id ??
        null
      );
    };

    // 把 MergeItem.raw 映射为 Prisma 写库数据
    const toData = (kind: SectionKind, item: MergeItem, extra: Record<string, unknown> = {}): Record<string, unknown> => {
      const raw = item.raw as Record<string, unknown>;
      switch (kind) {
        case "work":
          return {
            company: raw.company,
            companyNorm: normalizeCompany(String(raw.company)),
            title: raw.title,
            department: raw.department ?? null,
            employmentType: extra.employmentType ?? null,
            startDate: toDate(String(raw.startDate))!,
            endDate: toDate(raw.endDate as string),
            location: raw.location ?? null,
            description: raw.description ?? null,
            highlights: raw.highlights ?? [],
            lang: extra.lang ?? "zh",
          };
        case "project":
          return {
            name: raw.name,
            role: raw.role ?? null,
            startDate: toDate(raw.startDate as string),
            endDate: toDate(raw.endDate as string),
            description: raw.description ?? null,
            outcome: raw.outcome ?? null,
            links: raw.links ?? [],
            techStack: raw.techStack ?? [],
            lang: extra.lang ?? "zh",
            experienceId: (extra.experienceId as string) ?? null,
          };
        case "achievement":
          return {
            title: raw.title,
            metricValue: raw.metricValue ?? null,
            metricUnit: raw.metricUnit ?? null,
            metricText: raw.metricText ?? null,
            evidence: raw.evidence ?? null,
            occurredAt: toDate(raw.occurredAt as string),
          };
        case "education":
          return {
            school: raw.school,
            degree: raw.degree ?? null,
            major: raw.major ?? null,
            faculty: raw.faculty ?? null,
            startDate: toDate(raw.startDate as string),
            endDate: toDate(raw.endDate as string),
            gpa: raw.gpa ?? null,
            description: raw.description ?? null,
          };
        case "honor":
          return {
            title: raw.title,
            issuer: raw.issuer ?? null,
            date: toDate(raw.date as string),
            description: raw.description ?? null,
          };
      }
    };

    // 竞态合并：与活库已入库记录撞车（同身份+重叠）则合并更新，避免重复写入且不丢数据
    // 每个分栏只查一次库，之后在内存里维护（避免每条记录都全表扫描导致事务超时）
    const liveCache = new Map<SectionKind, Record<string, unknown>[]>();
    const liveRows = async (kind: SectionKind) => {
      let rows = liveCache.get(kind);
      if (!rows) {
        rows = await table(kind).findMany({ where: whereUserId(kind) });
        liveCache.set(kind, rows);
      }
      return rows;
    };
    const refreshLive = async (kind: SectionKind, rowId: string) => {
      const rows = liveCache.get(kind);
      if (!rows) return;
      const row = await table(kind).findUnique({ where: { id: rowId } });
      const i = rows.findIndex((r) => r.id === rowId);
      if (row) {
        if (i >= 0) rows[i] = row;
        else rows.push(row);
      }
    };
    const matchLive = async (kind: SectionKind, newItem: MergeItem): Promise<{ id: string } | null> => {
      const full = await liveRows(kind);
      const existingItems = toExistingItems(kind, full);
      for (let i = 0; i < existingItems.length; i++) {
        if (sectionCandidate(kind, newItem, existingItems[i])) return { id: String(full[i].id) };
      }
      return null;
    };

    const writeKind = async (
      kind: SectionKind,
      items: ApplyItem[],
      extraFor?: (item: ApplyItem) => Record<string, unknown>,
    ): Promise<void> => {
      // 仅 CareerExperience / Project 模型带 source + import_id 字段；
      // achievement / education / honor 没有这些字段，强塞会触发 PrismaClientValidationError。
      // 按 kind 决定是否附加入库来源标记。
      const importMeta = kind === "work" || kind === "project" ? { source: "import", importId: id } : {};
      for (const item of items) {
        const newItem = toNewItems(kind, [item as never])[0];
        const extra = extraFor ? extraFor(item) : {};
        // 合并到已有记录（玩家在确认页选择「合并 / 用新版覆盖」）
        if (item.mergeIntoId && ownedIds[kind].has(item.mergeIntoId)) {
          const data = dropEmpty(toData(kind, newItem, extra));
          // 用户没指定语言时，不把已有记录的语言改回默认 zh
          if (extra.lang === undefined) delete data.lang;
          await table(kind).update({ where: { id: item.mergeIntoId }, data });
          await refreshLive(kind, item.mergeIntoId);
          if (kind === "work") companyToExperienceId.set(normalizeCompany(String(newItem.raw.company)), item.mergeIntoId);
          continue;
        }
        // 玩家显式选择「两者都保留」
        if (item.forceCreate) {
          const created = await table(kind).create({
            data: { userId, ...toData(kind, newItem, extra), ...importMeta },
          });
          await refreshLive(kind, created.id);
          if (kind === "work") companyToExperienceId.set(normalizeCompany(String(newItem.raw.company)), created.id);
          continue;
        }
        // 竞态兜底：与活库已入库记录撞车（同身份+重叠）则合并更新
        const hit = await matchLive(kind, newItem);
        if (hit) {
          const full = await table(kind).findUnique({ where: { id: hit.id } });
          const merged = mergeItems(kind, newItem, toExistingItems(kind, [full!])[0]);
          await table(kind).update({
            where: { id: hit.id },
            data: toData(kind, merged, extra),
          });
          await refreshLive(kind, hit.id);
          if (kind === "work") companyToExperienceId.set(normalizeCompany(String(merged.raw.company)), hit.id);
          continue;
        }
        const created = await table(kind).create({
          data: { userId, ...toData(kind, newItem, extra), ...importMeta },
        });
        await refreshLive(kind, created.id);
        if (kind === "work") companyToExperienceId.set(normalizeCompany(String(newItem.raw.company)), created.id);
      }
    };

    // 1. 工作经历（先写，建立 company→experienceId 映射供项目挂靠）
    await writeKind("work", input.experiences, (e) => ({ employmentType: e.employmentType, lang: e.lang }));

    // 2. 项目：belongsToCompany 先匹配本次创建的经历，再匹配库内已有经历
    const projectsWithExp = await Promise.all(
      input.projects.map(async (p) => ({ ...p, experienceId: await resolveExperienceId(p.belongsToCompany) })),
    );
    await writeKind("project", projectsWithExp, (p) => ({ experienceId: p.experienceId, lang: p.lang }));

    // 3. 技能：已存在（nameNorm 撞车）则跳过，不覆盖用户手工数据
    let skillCreated = 0;
    let skillSkipped = 0;
    for (const skill of input.skills) {
      const nameNorm = normalizeSkill(skill.name);
      const existing = await tx.skill.findUnique({
        where: { userId_nameNorm: { userId, nameNorm } },
      });
      if (existing) {
        skillSkipped++;
        continue;
      }
      await tx.skill.create({
        data: { userId, name: skill.name, nameNorm, category: skill.category, level: skill.level ?? 0, levelSource: "ai" },
      });
      skillCreated++;
    }

    // 4. 成果 / 教育 / 荣誉（均支持 AI 判重合并）
    await writeKind("achievement", input.achievements);
    await writeKind("education", input.educations);
    await writeKind("honor", input.honors);

    const summary = {
      experiences: input.experiences.length,
      projects: input.projects.length,
      skills: skillCreated,
      skillsSkipped: skillSkipped,
      achievements: input.achievements.length,
      educations: input.educations.length,
      honors: input.honors.length,
    };

    // 5. 导入记录归档 + 画像置脏
    await tx.resumeImport.update({ where: { id }, data: { appliedDiff: summary } });
    await tx.careerProfile.upsert({
      where: { userId },
      update: { isStale: true },
      create: { userId, isStale: true },
    });

    return summary;
  }, { timeout: 60_000, maxWait: 10_000 });

  return ok({ applied: counts });
});
