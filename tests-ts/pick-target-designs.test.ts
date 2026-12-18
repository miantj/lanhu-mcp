import { describe, expect, it } from "vitest";

import { parseLanhuUrl } from "../src/lanhu/client.js";
import {
  DESIGN_BATCH_MAX,
  resolveDesignSelection,
} from "../src/tools/design-selection.js";
import type { LanhuDesignSummary } from "../src/shared/types.js";

function makeDesign(
  overrides: Partial<LanhuDesignSummary> & { id: string; name: string; index: number },
): LanhuDesignSummary {
  return {
    width: 375,
    height: 812,
    url: `https://img.lanhuapp.com/${overrides.id}.png`,
    hasComment: false,
    source: "projectImages",
    raw: {},
    ...overrides,
  };
}

const designs: LanhuDesignSummary[] = [
  makeDesign({ index: 1, id: "3e6d932e-8523-43d5-a08c-c9b3085ef23b", name: "首页" }),
  makeDesign({ index: 2, id: "a1b2c3d4-e5f6-7890-abcd-ef1234567890", name: "详情页" }),
  makeDesign({
    index: 3,
    id: "deadbeef-0000-1111-2222-333344445555",
    name: "我的售后单-售后退货包裹汇总",
  }),
  makeDesign({
    index: 4,
    id: "cafe0000-0000-1111-2222-333344445555",
    name: "我的售后单-仓库仍未收件拆包",
  }),
];

const browseParsed = parseLanhuUrl(
  "https://lanhuapp.com/web/#/item/project/stage?tid=t1&pid=p1",
);

const focusParsed = parseLanhuUrl(
  "https://lanhuapp.com/web/#/item/project/stage?tid=t1&pid=p1&image_id=deadbeef-0000-1111-2222-333344445555",
);

describe("resolveDesignSelection", () => {
  it("selects design by UUID (id)", () => {
    const result = resolveDesignSelection(
      designs,
      browseParsed,
      "3e6d932e-8523-43d5-a08c-c9b3085ef23b",
    );
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.designs[0].name).toBe("首页");
      expect(result.matchMode).toBe("exact");
    }
  });

  it("selects multiple designs by UUID array", () => {
    const result = resolveDesignSelection(designs, browseParsed, [
      "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "deadbeef-0000-1111-2222-333344445555",
    ]);
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.designs.map((d) => d.name)).toEqual([
        "详情页",
        "我的售后单-售后退货包裹汇总",
      ]);
    }
  });

  it("selects by index", () => {
    const result = resolveDesignSelection(designs, browseParsed, "2");
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.designs[0].name).toBe("详情页");
      expect(result.matchMode).toBe("index");
    }
  });

  it("selects by exact name", () => {
    const result = resolveDesignSelection(designs, browseParsed, "详情页");
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.designs[0].id).toBe("a1b2c3d4-e5f6-7890-abcd-ef1234567890");
    }
  });

  it("selects by unique name substring", () => {
    const result = resolveDesignSelection(designs, browseParsed, "售后退货包裹汇总");
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.designs[0].name).toBe("我的售后单-售后退货包裹汇总");
      expect(result.matchMode).toBe("contains");
    }
  });

  it("returns candidates when substring matches multiple designs", () => {
    const result = resolveDesignSelection(designs, browseParsed, "我的售后单");
    expect(result.status).toBe("candidates");
    if (result.status === "candidates") {
      expect(result.candidates).toHaveLength(2);
      expect(result.query).toBe("我的售后单");
    }
  });

  it("analyzes design_names=all when catalog fits BATCH_MAX", () => {
    const result = resolveDesignSelection(designs, browseParsed, "all");
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.designs).toHaveLength(4);
    }
  });

  it("returns catalog for design_names=all when project exceeds BATCH_MAX", () => {
    const many = Array.from({ length: DESIGN_BATCH_MAX + 1 }, (_, i) =>
      makeDesign({ index: i + 1, id: `id-${i}`, name: `稿${i}` }),
    );
    const result = resolveDesignSelection(many, browseParsed, "all");
    expect(result.status).toBe("catalog");
    if (result.status === "catalog") {
      expect(result.reason).toBe("analyze_all_disabled");
      expect(result.designs).toHaveLength(DESIGN_BATCH_MAX + 1);
    }
  });

  it("returns catalog when browse URL has no design_names", () => {
    const result = resolveDesignSelection(designs, browseParsed);
    expect(result.status).toBe("catalog");
    if (result.status === "catalog") {
      expect(result.reason).toBe("target_required");
    }
  });

  it("focuses URL image_id when design_names omitted", () => {
    const result = resolveDesignSelection(designs, focusParsed);
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.designs[0].id).toBe("deadbeef-0000-1111-2222-333344445555");
      expect(result.matchMode).toBe("focus");
    }
  });

  it("deduplicates when same design matched multiple times", () => {
    const result = resolveDesignSelection(designs, browseParsed, [
      "3e6d932e-8523-43d5-a08c-c9b3085ef23b",
      "首页",
    ]);
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.designs).toHaveLength(1);
    }
  });

  it("prefers id over name when both could match", () => {
    const specialDesigns = [
      makeDesign({ index: 1, id: "special-id", name: "other-name" }),
      makeDesign({ index: 2, id: "other-id", name: "special-id" }),
    ];
    const result = resolveDesignSelection(specialDesigns, browseParsed, "special-id");
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.designs[0].index).toBe(1);
    }
  });

  it("errors for unmatched UUID", () => {
    const result = resolveDesignSelection(
      designs,
      browseParsed,
      "00000000-0000-0000-0000-000000000000",
    );
    expect(result.status).toBe("error");
  });

  it("does not silently fall back to URL image_id when name misses", () => {
    const result = resolveDesignSelection(designs, focusParsed, "nonexistent");
    expect(result.status).toBe("error");
  });

  it("matches UUID case-insensitively", () => {
    const result = resolveDesignSelection(
      designs,
      browseParsed,
      "3E6D932E-8523-43D5-A08C-C9B3085EF23B",
    );
    expect(result.status).toBe("ready");
  });

  it("rejects batches over DESIGN_BATCH_MAX", () => {
    const many = Array.from({ length: DESIGN_BATCH_MAX + 1 }, (_, i) =>
      makeDesign({
        index: i + 1,
        id: `id-${i}`,
        name: `稿${i}`,
      }),
    );
    const result = resolveDesignSelection(
      many,
      browseParsed,
      many.map((d) => d.id),
    );
    expect(result.status).toBe("error");
    if (result.status === "error") {
      expect(result.message).toContain(String(DESIGN_BATCH_MAX));
    }
  });

  it("design_names=all with URL image_id focuses that design (old-compat)", () => {
    const result = resolveDesignSelection(designs, focusParsed, "all");
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.designs).toHaveLength(1);
      expect(result.designs[0].id).toBe("deadbeef-0000-1111-2222-333344445555");
      expect(result.matchMode).toBe("focus");
    }
  });

  it("marks focused entries in oversized-all catalog", () => {
    const many = Array.from({ length: DESIGN_BATCH_MAX + 1 }, (_, i) =>
      makeDesign({
        index: i + 1,
        id: i === 2 ? "deadbeef-0000-1111-2222-333344445555" : `id-${i}`,
        name: `稿${i}`,
      }),
    );
    const result = resolveDesignSelection(many, focusParsed, "all");
    // focus wins over all → ready, not catalog
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.designs[0].id).toBe("deadbeef-0000-1111-2222-333344445555");
    }
  });
});
