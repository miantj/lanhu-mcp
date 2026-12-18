import { beforeEach, describe, expect, it } from "vitest";

import { LanhuClient } from "../src/lanhu/client.js";
import { listDesigns } from "../src/lanhu/designs.js";
import { clearTeamIdCache, lookupTeamId } from "../src/lanhu/tid-cache.js";

function createJsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

describe("tid cache", () => {
  beforeEach(() => {
    clearTeamIdCache();
  });

  it("remembers tid after a successful project list and reuses it", async () => {
    const paths: string[] = [];
    const client = new LanhuClient({
      fetchImpl: async (input) => {
        const url = input instanceof Request ? new URL(input.url) : new URL(String(input));
        paths.push(url.pathname);

        if (url.pathname === "/api/project/images") {
          expect(url.searchParams.get("team_id")).toBe("team-cached");
          return createJsonResponse({
            code: "00000",
            data: {
              name: "项目",
              images: [{ id: "image-a", name: "首页", width: 375, height: 812 }],
            },
          });
        }

        throw new Error(`unexpected ${url.pathname}`);
      },
    });

    await listDesigns(
      client,
      "https://lanhuapp.com/web/#/item/project/stage?tid=team-cached&pid=project-cache",
    );
    expect(lookupTeamId("project-cache")).toBe("team-cached");

    await listDesigns(
      client,
      "https://lanhuapp.com/web/#/item/project/stage?pid=project-cache&image_id=image-a",
    );
    // With cached tid, stage+image_id lists the full project catalog (not single-doc).
    expect(paths.filter((path) => path === "/api/project/images")).toHaveLength(2);
  });
});
