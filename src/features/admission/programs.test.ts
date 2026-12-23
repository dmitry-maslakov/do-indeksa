import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkedPrograms,
  facultyPrograms,
  getProgram,
  moduleKindOf,
  neighbours,
  otherExams,
  programExam,
  programsWith,
  similarPrograms,
} from "./programs";

describe("programs", () => {
  it("gives a page only to a checked programme of an open exam", () => {
    expect(checkedPrograms.map((p) => p.slug)).toEqual([
      "ra",
      "softver",
      "siit",
    ]);
    expect(getProgram("ftn", "ra")?.name).toBe("Računarstvo i automatika");
    expect(getProgram("ftn", "geodezija")).toBeUndefined();
    expect(getProgram("ftn", "nema-smera")).toBeUndefined();
  });

  it("lists the programmes on the same exam without the programme", () => {
    const ra = getProgram("ftn", "ra");
    expect(
      ra && neighbours(ra).map(({ slug, linked }) => ({ slug, linked })),
    ).toEqual([
      { slug: "mehatronika", linked: false },
      { slug: "siit", linked: true },
    ]);
    expect(ra && programExam(ra).id).toBe("ftn-p1");
  });

  it("names the exams that may be taken instead", () => {
    expect(facultyPrograms("ftn").map(otherExams)).toEqual([
      ["P1"],
      [],
      [],
      [],
    ]);
  });

  it("lists the programmes that accept an exam", () => {
    const slugs = (exam: string) => programsWith(exam).map((p) => p.slug);
    expect(slugs("ftn-p1")).toEqual(["geodezija", "mehatronika", "ra", "siit"]);
    expect(slugs("ftn-p3")).toEqual(["geodezija"]);
  });

  it("compares a programme with similar ones of its faculty", () => {
    const pairs = checkedPrograms.flatMap((own) =>
      similarPrograms(own).map((similar) => ({ own, ...similar })),
    );
    expect(pairs.length).toBeGreaterThan(0);
    for (const { own, program, linked, years, shared, total } of pairs) {
      expect(program.faculty).toBe(own.faculty);
      expect(program.slug).not.toBe(own.slug);
      expect(linked).toBe(Boolean(getProgram(own.faculty, program.slug)));
      expect([1, 2]).toContain(years);
      expect(total).toBeGreaterThan(0);
      expect(shared).toBeLessThanOrEqual(total);
    }
  });

  it("names the kind of choice only when there are modules", () => {
    const [ra, siit] = ["ra", "siit"].map((slug) => getProgram("ftn", slug));
    expect(ra && moduleKindOf(ra)).toBe("module");
    expect(siit && moduleKindOf(siit)).toBe("none");
  });

  it("builds module ids from module names", () => {
    expect(getProgram("ftn", "ra")?.moduleIds).toEqual(["modul-a", "modul-b"]);
  });
});

describe("programGroups", () => {
  afterEach(() => {
    vi.doUnmock("content-collections");
  });

  const groupsWith = async (open: boolean) => {
    vi.resetModules();
    vi.doMock("content-collections", async (importOriginal) => {
      const content =
        await importOriginal<typeof import("content-collections")>();
      return {
        ...content,
        allExams: content.allExams.flatMap((e) =>
          e.id === "etf-math"
            ? [e, { ...e, id: "etf-physics", segment: "physics", open }]
            : [e],
        ),
        allPrograms: content.allPrograms.map((p) =>
          p.slug === "er" ? { ...p, otherExams: ["etf-physics"] } : p,
        ),
      };
    });
    const { programGroups } = await import("./programs");
    return programGroups("etf").map(({ exam, programs, accepting }) => ({
      exam: exam.id,
      programs: programs.map((p) => p.slug),
      accepting: accepting.map((p) => p.slug),
    }));
  };

  const math = {
    exam: "etf-math",
    programs: ["er", "softver"],
    accepting: ["er", "softver"],
  };

  it("keeps an open exam accepted only as an alternative", async () => {
    expect(await groupsWith(true)).toEqual([
      math,
      { exam: "etf-physics", programs: [], accepting: ["er"] },
    ]);
  });

  it("drops a closed exam accepted only as an alternative", async () => {
    expect(await groupsWith(false)).toEqual([math]);
  });
});
