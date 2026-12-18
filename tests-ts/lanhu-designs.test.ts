import { beforeEach, describe, expect, it } from "vitest";

import { LanhuClient, parseLanhuUrl } from "../src/lanhu/client.js";
import {
  createSlicesResultFromSketch,
  extractSlicesFromSketch,
  getDesignSchemaJson,
  getSketchJson,
  listDesigns,
} from "../src/lanhu/designs.js";
import { clearTeamIdCache } from "../src/lanhu/tid-cache.js";

function createJsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      "content-type": "application/json",
    },
  });
}

describe("parseLanhuUrl", () => {
  it("parses detailDetach URLs with image_id", () => {
    const parsed = parseLanhuUrl(
      "https://lanhuapp.com/web/#/item/project/detailDetach?tid=team-1&pid=project-1&image_id=image-1",
    );

    expect(parsed.kind).toBe("design");
    expect(parsed.route).toBe("/item/project/detailDetach");
    expect(parsed.teamId).toBe("team-1");
    expect(parsed.projectId).toBe("project-1");
    expect(parsed.docId).toBe("image-1");
    expect(parsed.imageId).toBe("image-1");
  });

  it("allows detailDetach URLs without team id", () => {
    const parsed = parseLanhuUrl(
      "https://lanhuapp.com/web/#/item/project/detailDetach?pid=project-1&image_id=image-1",
    );

    expect(parsed.kind).toBe("design");
    expect(parsed.teamId).toBeUndefined();
    expect(parsed.projectId).toBe("project-1");
    expect(parsed.docId).toBe("image-1");
  });

  it("allows stage URLs with image_id without team id", () => {
    const parsed = parseLanhuUrl(
      "https://lanhuapp.com/web/#/item/project/stage?pid=project-1&image_id=image-1",
    );

    expect(parsed.kind).toBe("design");
    expect(parsed.teamId).toBeUndefined();
    expect(parsed.projectId).toBe("project-1");
    expect(parsed.docId).toBe("image-1");
    expect(parsed.imageId).toBe("image-1");
  });

  it("allows stage browse URLs without team id", () => {
    const parsed = parseLanhuUrl("https://lanhuapp.com/web/#/item/project/stage?pid=project-1");
    expect(parsed.kind).toBe("design");
    expect(parsed.projectId).toBe("project-1");
    expect(parsed.teamId).toBeUndefined();
  });

  it("still requires tid for non-design URLs", () => {
    expect(() =>
      parseLanhuUrl("https://lanhuapp.com/web/#/item/project/product?pid=project-1&docId=doc-1"),
    ).toThrow(/tid/);
  });
});

describe("getDesignSchemaJson", () => {
  it.each(["v1", undefined])("only fetches multi_info when version %s is missing", async version => {
    const paths: string[] = [];
    const client = new LanhuClient({ fetchImpl: async input => {
      const url = new URL(String(input));
      paths.push(url.pathname);
      if (url.pathname === "/api/project/multi_info") {
        return createJsonResponse({ code: 0, data: { images: [{ id: "img", latest_version: "v1" }] } });
      }
      if (url.pathname === "/schema.json") return createJsonResponse({ type: "div" });
      expect(url.searchParams.get("version_id")).toBe("v1");
      return createJsonResponse({ code: 0, data: { data_resource_url: "https://cdn.example.com/schema.json" } });
    } });
    const result = await getDesignSchemaJson(client, "img", "team", "project", version);
    expect(result.schema).toEqual({ type: "div" });
    expect(paths).toHaveLength(version ? 2 : 3);
  });
});

describe("listDesigns", () => {
  beforeEach(() => {
    clearTeamIdCache();
  });

  it("uses HAR detail flow for detailDetach single-image links with team id", async () => {
    const seenRequests: string[] = [];
    const client = new LanhuClient({
      fetchImpl: async (input) => {
        const url = input instanceof Request ? new URL(input.url) : new URL(String(input));
        seenRequests.push(url.toString());

        if (url.pathname === "/api/project/multi_info") {
          expect(url.searchParams.get("project_id")).toBe("project-1");
          expect(url.searchParams.get("team_id")).toBe("team-1");
          expect(url.searchParams.get("img_limit")).toBe("1");
          expect(url.searchParams.get("detach")).toBe("1");

          return createJsonResponse({
            code: "00000",
            result: {
              name: "订单项目",
            },
          });
        }

        expect(url.pathname).toBe("/api/project/image");
        expect(url.searchParams.get("dds_status")).toBe("1");
        expect(url.searchParams.get("image_id")).toBe("image-1");
        expect(url.searchParams.get("team_id")).toBe("team-1");
        expect(url.searchParams.get("project_id")).toBe("project-1");
        expect(url.searchParams.get("all_versions")).toBe("0");

        return createJsonResponse({
          code: "00000",
          result: {
            id: "image-1",
            name: "详情页首图",
            width: 375,
            height: 812,
            url: "https://img.lanhuapp.com/XDCoverPNGORG/demo.png",
            update_time: "2026-03-31T10:00:00Z",
          },
        });
      },
    });

    const result = await listDesigns(
      client,
      "https://lanhuapp.com/web/#/item/project/detailDetach?tid=team-1&pid=project-1&image_id=image-1",
    );

    expect(seenRequests.map((requestUrl) => new URL(requestUrl).pathname)).toEqual([
      "/api/project/multi_info",
      "/api/project/image",
    ]);
    expect(result.source).toBe("detailDetach");
    expect(result.projectName).toBe("订单项目");
    expect(result.totalDesigns).toBe(1);
    expect(result.designs[0]).toMatchObject({
      id: "image-1",
      name: "详情页首图",
      width: 375,
      height: 812,
      url: "https://img.lanhuapp.com/XDCoverPNGORG/demo.png",
      source: "detailDetach",
    });
  });

  it("uses document detail flow for detailDetach links without team id", async () => {
    const client = new LanhuClient({
      fetchImpl: async (input) => {
        const url = input instanceof Request ? new URL(input.url) : new URL(String(input));

        expect(url.pathname).toBe("/api/project/image");
        expect(url.searchParams.get("pid")).toBe("project-1");
        expect(url.searchParams.get("image_id")).toBe("image-1");
        expect(url.searchParams.has("team_id")).toBe(false);

        return createJsonResponse({
          code: "00000",
          result: {
            id: "image-1",
            name: "详情页首图",
            url: "https://img.lanhuapp.com/XDCoverPNGORG/demo.png",
          },
        });
      },
    });

    const result = await listDesigns(
      client,
      "https://lanhuapp.com/web/#/item/project/detailDetach?pid=project-1&image_id=image-1",
    );

    expect(result.source).toBe("detailDetach");
    expect(result.params.teamId).toBeUndefined();
    expect(result.designs[0].url).toBe("https://img.lanhuapp.com/XDCoverPNGORG/demo.png");
  });

  it("lists full project catalog via /api/project/images for stage links without team id", async () => {
    const client = new LanhuClient({
      fetchImpl: async (input) => {
        const url = input instanceof Request ? new URL(input.url) : new URL(String(input));
        expect(url.pathname).toBe("/api/project/images");
        expect(url.searchParams.get("project_id")).toBe("project-1");
        expect(url.searchParams.has("team_id")).toBe(false);
        return createJsonResponse({
          code: "00000",
          data: {
            name: "售后项目",
            images: [
              { id: "image-1", name: "售后退货包裹汇总" },
              { id: "image-9", name: "我的售后单-仓库仍未收件拆包" },
            ],
          },
        });
      },
    });

    const result = await listDesigns(
      client,
      "https://lanhuapp.com/web/#/item/project/stage?pid=project-1&image_id=image-9",
    );

    expect(result.source).toBe("projectImages");
    expect(result.totalDesigns).toBe(2);
    expect(result.designs[1].name).toBe("我的售后单-仓库仍未收件拆包");
  });

  it("falls back to single-document flow if /api/project/images rejects missing team id when image_id is present", async () => {
    const client = new LanhuClient({
      fetchImpl: async (input) => {
        const url = input instanceof Request ? new URL(input.url) : new URL(String(input));
        if (url.pathname === "/api/project/images") {
          return createJsonResponse({ code: "10001", msg: "team_id required" });
        }
        expect(url.pathname).toBe("/api/project/image");
        expect(url.searchParams.get("pid")).toBe("project-1");
        expect(url.searchParams.get("image_id")).toBe("image-9");
        return createJsonResponse({
          code: "00000",
          result: {
            id: "image-9",
            name: "我的售后单-仓库仍未收件拆包",
            url: "https://img.lanhuapp.com/cover.png",
          },
        });
      },
    });

    const result = await listDesigns(
      client,
      "https://lanhuapp.com/web/#/item/project/stage?pid=project-1&image_id=image-9",
    );

    expect(result.source).toBe("detailDetach");
    expect(result.totalDesigns).toBe(1);
    expect(result.designs[0].name).toBe("我的售后单-仓库仍未收件拆包");
  });

  it("maps /api/project/images into ordered design summaries", async () => {
    const client = new LanhuClient({
      fetchImpl: async (input) => {
        const url = input instanceof Request ? new URL(input.url) : new URL(String(input));

        expect(url.pathname).toBe("/api/project/images");
        expect(url.searchParams.get("project_id")).toBe("project-2");
        expect(url.searchParams.get("team_id")).toBe("team-2");
        expect(url.searchParams.get("dds_status")).toBe("1");
        expect(url.searchParams.get("position")).toBe("1");
        expect(url.searchParams.get("show_cb_src")).toBe("1");
        expect(url.searchParams.get("comment")).toBe("1");

        return createJsonResponse({
          code: "00000",
          data: {
            name: "订单设计稿",
            images: [
              {
                id: "image-a",
                name: "首页",
                width: 375,
                height: 812,
                url: "https://img.lanhuapp.com/home.png",
                has_comment: true,
                update_time: "2026-03-31T10:00:00Z",
              },
              {
                id: "image-b",
                name: "详情页",
                width: 390,
                height: 844,
                url: "https://img.lanhuapp.com/detail.png",
                has_comment: false,
                update_time: "2026-03-31T10:05:00Z",
              },
            ],
          },
        });
      },
    });

    const result = await listDesigns(
      client,
      "https://lanhuapp.com/web/#/item/project/stage?tid=team-2&pid=project-2",
    );

    expect(result.source).toBe("projectImages");
    expect(result.projectName).toBe("订单设计稿");
    expect(result.totalDesigns).toBe(2);
    expect(result.designs.map((design) => ({ index: design.index, id: design.id, name: design.name }))).toEqual([
      { index: 1, id: "image-a", name: "首页" },
      { index: 2, id: "image-b", name: "详情页" },
    ]);
  });
});

describe("getSketchJson", () => {
  it("loads Sketch JSON from detailDetach document info without team id", async () => {
    const seenPaths: string[] = [];
    const client = new LanhuClient({
      fetchImpl: async (input) => {
        const url = input instanceof Request ? new URL(input.url) : new URL(String(input));
        seenPaths.push(url.pathname);

        if (url.pathname === "/api/project/image") {
          expect(url.searchParams.get("pid")).toBe("project-1");
          expect(url.searchParams.get("image_id")).toBe("image-1");
          expect(url.searchParams.has("team_id")).toBe(false);

          return createJsonResponse({
            code: "00000",
            result: {
              id: "image-1",
              name: "首页",
              versions: [{
                id: "version-1",
                json_url: "https://assets.lanhuapp.com/XDJSON/demo.json",
              }],
            },
          });
        }

        expect(url.toString()).toBe("https://assets.lanhuapp.com/XDJSON/demo.json");
        return createJsonResponse({
          device: "iPhone",
          artboard: { layers: [] },
        });
      },
    });

    const result = await getSketchJson(client, "image-1", undefined, "project-1");

    expect(seenPaths).toEqual(["/api/project/image", "/XDJSON/demo.json"]);
    expect(result.versionId).toBe("version-1");
    expect(result.sketch).toMatchObject({ device: "iPhone" });
  });
});

describe("Sketch slice extraction", () => {
  it("extracts legacy info slices from an already-loaded Sketch result", () => {
    const legacySliceSketch = {
      width: 375,
      height: 667,
      info: [{
        ddsType: "groupLayer",
        name: "Content",
        layers: [{
          ddsType: "bitmapLayer",
          name: "Legacy icon",
          ddsOriginFrame: { x: 320, y: 110, width: 24, height: 24 },
          ddsImage: {
            imageUrl: "https://cdn.example.com/legacy-icon.png",
            size: "24x24",
          },
        }],
      }],
    };
    const result = createSlicesResultFromSketch({
      imageId: "design-1",
      versionId: "version-1",
      jsonUrl: "https://assets.example.com/design-1.json",
      documentInfo: {
        name: "Legacy Home",
        width: 375,
        height: 667,
        versions: [{ version_info: "v1" }],
      },
      sketch: legacySliceSketch,
    });

    expect(result).toMatchObject({
      designId: "design-1",
      designName: "Legacy Home",
      canvasSize: { width: 375, height: 667 },
      totalSlices: 1,
    });
    expect(result.slices[0]).toMatchObject({
      name: "Legacy icon",
      downloadUrl: "https://cdn.example.com/legacy-icon.png",
      size: "24x24",
      position: { x: 320, y: 110 },
      layerPath: "Content/Legacy icon",
    });
  });

  it("accepts a valid empty board without producing slices", () => {
    expect(extractSlicesFromSketch({ board: { layers: [] } })).toEqual([]);
  });

  it("rejects slices from an unknown Sketch root", () => {
    expect(() => extractSlicesFromSketch({ unknown: true })).toThrow(
      "Unsupported Sketch structure: expected board.layers, artboard.layers, or info array.",
    );
  });
});
