import type { LanhuDesignSummary, LanhuUrlParams } from "../shared/types.js";

/** Max designs analyzed in one analyze/tokens/slices call. */
export const DESIGN_BATCH_MAX = 5;

export interface CompactDesign {
  index: number;
  id: string;
  name: string;
  width?: number;
  height?: number;
  focused?: boolean;
}

export type DesignSelectionResult =
  | { status: "ready"; designs: LanhuDesignSummary[]; matchMode: "focus" | "exact" | "contains" | "index" }
  | {
      status: "catalog";
      reason: string;
      hint: string;
      designs: CompactDesign[];
      focusedId?: string;
    }
  | {
      status: "candidates";
      query: string;
      hint: string;
      candidates: CompactDesign[];
      designs: CompactDesign[];
    }
  | {
      status: "error";
      message: string;
      hint: string;
      designs: CompactDesign[];
    };

function toCompact(design: LanhuDesignSummary, focusedId?: string): CompactDesign {
  return {
    index: design.index,
    id: design.id,
    name: design.name,
    width: design.width,
    height: design.height,
    ...(focusedId && design.id.toLowerCase() === focusedId.toLowerCase()
      ? { focused: true }
      : {}),
  };
}

export function toCompactCatalog(
  designs: LanhuDesignSummary[],
  focusedId?: string,
): CompactDesign[] {
  return designs.map((design) => toCompact(design, focusedId));
}

function normalizeDesignNames(designNames: string | string[]): string[] {
  return (Array.isArray(designNames) ? designNames : [designNames])
    .map((name) => String(name).trim())
    .filter(Boolean);
}

function findById(designs: LanhuDesignSummary[], id: string): LanhuDesignSummary | undefined {
  const lower = id.toLowerCase();
  return designs.find((design) => design.id.toLowerCase() === lower);
}

function findByExactName(
  designs: LanhuDesignSummary[],
  name: string,
): LanhuDesignSummary | undefined {
  return designs.find((design) => design.name === name);
}

function findByNameContains(designs: LanhuDesignSummary[], query: string): LanhuDesignSummary[] {
  if (!query) return [];
  return designs.filter((design) => design.name.includes(query));
}

/**
 * Resolve which designs to analyze.
 *
 * Rules:
 * - `all` + URL image_id → focused design only (old detailDetach / stage+image_id compat)
 * - `all` without focus → analyze when ≤ BATCH_MAX, else catalog (never dump whole project)
 * - URL image_id / docId with no design_names → focus that design
 * - name/id/index → exact first, then contains; multiple contains → candidates
 * - no target on browse URL → catalog
 */
export function resolveDesignSelection(
  designs: LanhuDesignSummary[],
  parsedUrl: LanhuUrlParams,
  designNames?: string | string[],
): DesignSelectionResult {
  const focusedId = parsedUrl.docId ?? parsedUrl.imageId;
  const catalog = toCompactCatalog(designs, focusedId);

  if (designNames !== undefined) {
    const requested = normalizeDesignNames(designNames);
    if (requested.length === 1 && requested[0].toLowerCase() === "all") {
      // Old docs said detailDetach/stage+image_id → design_names='all'. Keep that as focus.
      if (focusedId) {
        const focused = findById(designs, focusedId);
        if (focused) {
          return { status: "ready", designs: [focused], matchMode: "focus" };
        }
        if (designs.length === 1) {
          return { status: "ready", designs, matchMode: "focus" };
        }
      }
      if (designs.length > 0 && designs.length <= DESIGN_BATCH_MAX) {
        return { status: "ready", designs, matchMode: "exact" };
      }
      return {
        status: "catalog",
        reason: "analyze_all_disabled",
        hint:
          "Too many designs for design_names='all'. Call mode='list', then analyze specific " +
          "name/id (batch max " +
          String(DESIGN_BATCH_MAX) +
          "), or open a URL with image_id.",
        designs: catalog,
        focusedId,
      };
    }

    if (requested.length === 0) {
      // fall through to focus / catalog
    } else {
      const selected: LanhuDesignSummary[] = [];
      const seen = new Set<string>();
      let matchMode: "exact" | "contains" | "index" = "exact";

      for (const raw of requested) {
        if (/^\d+$/.test(raw)) {
          const byIndex = designs.find((design) => design.index === Number(raw));
          if (!byIndex) {
            return {
              status: "error",
              message: `No design at index ${raw}.`,
              hint: "Use mode='list' to see available index/name/id.",
              designs: catalog,
            };
          }
          if (!seen.has(byIndex.id)) {
            seen.add(byIndex.id);
            selected.push(byIndex);
          }
          matchMode = matchMode === "contains" ? "contains" : "index";
          continue;
        }

        const byId = findById(designs, raw);
        if (byId) {
          if (!seen.has(byId.id)) {
            seen.add(byId.id);
            selected.push(byId);
          }
          continue;
        }

        const byExact = findByExactName(designs, raw);
        if (byExact) {
          if (!seen.has(byExact.id)) {
            seen.add(byExact.id);
            selected.push(byExact);
          }
          continue;
        }

        const containsHits = findByNameContains(designs, raw);
        if (containsHits.length === 1) {
          matchMode = "contains";
          if (!seen.has(containsHits[0].id)) {
            seen.add(containsHits[0].id);
            selected.push(containsHits[0]);
          }
          continue;
        }
        if (containsHits.length > 1) {
          return {
            status: "candidates",
            query: raw,
            hint:
              "Multiple designs match this name. Pass an exact name or id from candidates.",
            candidates: containsHits.map((design) => toCompact(design, focusedId)),
            designs: catalog,
          };
        }

        return {
          status: "error",
          message: `No design matched "${raw}".`,
          hint: "Use mode='list' for the catalog, or pass a substring / exact name / id.",
          designs: catalog,
        };
      }

      if (selected.length > DESIGN_BATCH_MAX) {
        return {
          status: "error",
          message: `Too many designs selected (${selected.length}). Max is ${DESIGN_BATCH_MAX}.`,
          hint: "Analyze in smaller batches by id/name.",
          designs: catalog,
        };
      }

      return { status: "ready", designs: selected, matchMode };
    }
  }

  // No design_names (or empty): Focus URL → single design; else catalog
  if (focusedId) {
    const focused = findById(designs, focusedId);
    if (focused) {
      return { status: "ready", designs: [focused], matchMode: "focus" };
    }
    // detailDetach list is often exactly one item whose id may differ slightly — use sole design
    if (designs.length === 1) {
      return { status: "ready", designs: designs, matchMode: "focus" };
    }
    return {
      status: "error",
      message: `URL image_id=${focusedId} was not found in the project catalog.`,
      hint: "Call mode='list' and pick a valid id/name.",
      designs: catalog,
    };
  }

  return {
    status: "catalog",
    reason: "target_required",
    hint:
      "Pass design_names as exact name, id, or index after reviewing the catalog. " +
      "Do not use 'all' for detail fetch.",
    designs: catalog,
  };
}

/** Thin helper for callers that only need ready designs (empty if not ready). */
export function pickTargetDesigns(
  designs: LanhuDesignSummary[],
  parsedUrl: LanhuUrlParams,
  designNames: string | string[],
): LanhuDesignSummary[] {
  const result = resolveDesignSelection(designs, parsedUrl, designNames);
  return result.status === "ready" ? result.designs : [];
}
